export interface Restaurant {
  id: string;
  name: string;
  category: string;
  /** All food groups served; category remains the primary display label. */
  categories?: string[];
  address: string;
  phone?:string|null; crowdAt?:string|null; staff?:boolean;
  price: number;
  maxPrice: number;
  priceKnown?: boolean;
  sourceUrl?: string;
  sourceCheckedAt?: string;
  dataSource?: string;
  hours?: [string,string][] | null;
  rating: number;
  reviews: number;
  sample?: {
    itss?: boolean;
    crowd?: boolean;
    phone?: string;
    hours?: [string, string][];
    rating?: { average: number; count: number };
  };
  walk: number;
  wait: number;
  open: boolean;
  crowd: "Vắng" | "Bình thường" | "Vừa" | "Đông" | null;
  plans: number;
  coordinate: [number, number];
  image: string;
  reason: string;
  amenities: string[];
  menu: { name: string; price: number }[];
}
export interface SampleRestaurantReview {
  author?: string;
  taste?: number;
  portion?: number;
  value?: number;
  createdAt?: string;
  dish?: string;
  hasPhoto?: boolean;
  id: string;
  rating: number;
  body: string;
  image: string;
}
export interface DataEnvelope<T> {
  data: T;
  source: "verified" | "unverified" | "sample";
  updatedAt: string | null;
}
export interface AccountPlan { id:string; restaurantId:string; arrival:string; people:number; expires:number; status:'planned'|'arrived' }
export interface StaffVenue {slug:string;name:string;address:string}
export interface PublicReview {id:string;author:string;rating:number;body:string;createdAt:string;taste:number;portion:number;value:number;verified:boolean;hasPhoto:boolean}
export interface AccountState {
  user:{id:string;name:string;email:string;emailVerified:boolean}|null;
  saved:string[];plan:AccountPlan|null;
  reviews:Record<string,{rating:number;body?:string;taste?:number;portion?:number;value?:number;photoId?:string;history:number[]}>;
}
export interface RestaurantQuery {
  text: string;
  budget: number;
  walkingMinutes: number;
  mealMinutes: number;
  openOnly: boolean;
  origin: [number, number];
  returnTo: [number, number];
}
export type VisitStatus =
  "planned" | "travelling" | "arrived" | "left" | "cancelled" | "expired";
export interface VisitPlan {
  id: string;
  restaurantId: string;
  arrivalAt: string;
  partySize: number;
  expiresAt: string;
  status: VisitStatus;
  version: number;
}
export type RealtimeEvent =
  | {
      type: "visit-count.updated";
      restaurantId: string;
      expectedVisitors: number;
      windowStart: string;
      windowEnd: string;
      updatedAt: string;
      version: number;
    }
  | {
      type: "crowd-report.updated";
      restaurantId: string;
      level: "quiet" | "moderate" | "busy" | null;
      updatedAt: string;
      sampleCount: number;
    };
export interface FoodMapService {
  search(
    query: RestaurantQuery,
    signal: AbortSignal,
  ): Promise<DataEnvelope<Restaurant[]>>;
  createVisit(input: {
    restaurantId: string;
    arrivalAt: string;
    partySize: number;
    idempotencyKey: string;
  }): Promise<VisitPlan>;
  updateVisit(
    id: string,
    input: Partial<Pick<VisitPlan, "arrivalAt" | "partySize" | "status">>,
    expectedVersion: number,
  ): Promise<VisitPlan>;
  setRating(
    restaurantId: string,
    stars: number,
  ): Promise<{ currentRating: number; historyId: string }>;
  subscribe(onEvent: (event: RealtimeEvent) => void): () => void;
}

export interface RestaurantSourceDraft {
  phone?:string|null;
  name: string;
  address: string;
  sourceUrl: string;
}

export interface AdminRestaurant extends RestaurantSourceDraft {
  slug:string;
  id: string;
  status: 'active' | 'inactive';
  latitude: number;
  longitude: number;
  description: string | null;
  duration: number;
  image: string;
  priceMin: number | null;
  priceMax: number | null;
  categories: string[];
  hours: [string, string][];
}

export interface AdminCatalog {
  restaurants: AdminRestaurant[];
  drafts: RestaurantSourceDraft[];
}

export interface SaveAdminRestaurant extends RestaurantSourceDraft {
  id?: string;
  status: 'draft' | 'active' | 'inactive';
  latitude?: number;
  longitude?: number;
  description?: string;
  duration?: number;
  photo?: string;
  priceMin?: number;
  priceMax?: number;
  categories?: string[];
  hours?: [string, string][];
}
