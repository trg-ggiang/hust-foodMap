import { Injectable, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import type { DataEnvelope, Restaurant } from "@hust-foodmap/contracts";
import { Pool } from "pg";
import { databaseUrl } from "../database-url";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

interface CatalogRow {
  public_id: string;
  data_source: DataEnvelope<Restaurant>["source"];
  updated_at: Date;
  payload: Restaurant;
}

@Injectable()
export class CatalogRepository implements OnModuleDestroy {
  private readonly localSource = process.env.CATALOG_SOURCE === "local";
  private readonly localFile = resolve(process.env.DATA_DIR || resolve(__dirname, "../../../../data"), "catalog.json");
  private readonly pool = process.env.DATABASE_URL && !this.localSource && process.env.CATALOG_SOURCE !== "sample"
    ? new Pool({
        connectionString: databaseUrl(process.env.DATABASE_URL),
        max: 5,
        connectionTimeoutMillis: 16000,
        idleTimeoutMillis: 90000,
        statement_timeout: 8000,
        application_name: "hust-foodmap-catalog",
      })
    : null;

  constructor() {
    if (process.env.CATALOG_SOURCE && !["sample", "database", "local"].includes(process.env.CATALOG_SOURCE)) {
      throw new Error("CATALOG_SOURCE must be sample, database or local");
    }
    if (process.env.CATALOG_SOURCE === "database" && !process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for the database catalog");
    }
    // pg emits background idle-client errors outside query promises.
    this.pool?.on("error", () => undefined);
  }

  get enabled() { return this.localSource || this.pool !== null; }

  async load(id?: string): Promise<DataEnvelope<Restaurant[]>> {
    if (this.localSource) {
      try {
        const snapshot = JSON.parse(await readFile(this.localFile, "utf8")) as DataEnvelope<Restaurant[]>;
        if (!Array.isArray(snapshot.data) || !["sample", "unverified", "verified"].includes(snapshot.source)) {
          throw new Error("Invalid local catalog");
        }
        return { ...snapshot, data: id === undefined ? snapshot.data : snapshot.data.filter(row => row.id === id) };
      } catch {
        throw new ServiceUnavailableException("Local restaurant catalog is temporarily unavailable");
      }
    }
    if (!this.pool) throw new ServiceUnavailableException("Database catalog is not configured");
    try {
      const result = await this.pool.query<CatalogRow>(
        `SELECT c.public_id, c.data_source, c.updated_at, (c.payload - 'sourceUrl' - 'sourceCheckedAt') || jsonb_build_object(
           'crowd',crowd.level,'crowdAt',crowd.reported_at,'staff',crowd.staff,'phone',contact.phone) AS payload
         FROM foodmap.api_restaurant_catalog c LEFT JOIN foodmap.public_crowd crowd ON crowd.public_id=c.public_id LEFT JOIN foodmap.public_contacts contact ON contact.public_id=c.public_id
         ${id === undefined ? "" : "WHERE c.public_id = $1"}
         ORDER BY c.public_id`,
        id === undefined ? [] : [id],
      );
      const rows = result.rows;
      const source = rows.length && rows.every(row => row.data_source === "sample") ? "sample"
        : rows.length && rows.every(row => row.data_source === "verified") ? "verified" : "unverified";
      const latest = rows.reduce((value, row) => Math.max(value, new Date(row.updated_at).getTime()), 0);
      return { data: rows.map(row => row.payload), source, updatedAt: latest ? new Date(latest).toISOString() : null };
    } catch {
      // Never leak the connection string, host, SQL, database error or credentials.
      throw new ServiceUnavailableException("Restaurant database is temporarily unavailable");
    }
  }

  async onModuleDestroy() { await this.pool?.end(); }
  async reviews(id:string) {
    if(!this.pool)return [];
    try {return (await this.pool.query('SELECT id,author,rating,body,taste,portion,value_score AS "value",verified,photo IS NOT NULL AS "hasPhoto",created_at AS "createdAt" FROM foodmap.public_reviews WHERE public_id=$1 ORDER BY created_at DESC LIMIT 30',[id])).rows;}
    catch {throw new ServiceUnavailableException('Chưa tải được đánh giá. Hãy thử lại.');}
  }
}
