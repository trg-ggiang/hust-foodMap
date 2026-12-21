import type { Restaurant, SampleRestaurantReview } from "@hust-foodmap/contracts";

import fixtures from "./itss.json";

const classData = new Map(Object.entries(fixtures));

// Keep the rehearsal order for equal walking times in the alternatives list.
export function classOrder(row: Restaurant) {
  if (!row.sample?.itss) return 2;
  if (row.id === "com-tho-bach-khoa-ta-quang-buu") return 0;
  if (row.id === "bun-ca-thai-binh-ta-quang-buu") return 1;
  return 2;
}

export function withClassData(row: Restaurant): Restaurant {
  const fixture = classData.get(row.id);
  if (!fixture || process.env.ITSS_MOCK === "false" || process.env.CATALOG_SOURCE === "sample") return row;

  const scenario = row.id === "com-tho-bach-khoa-ta-quang-buu" ||
    row.id === "bun-ca-thai-binh-ta-quang-buu";
  const price = row.priceKnown === false || !row.price ? fixture.price : row.price;
  const crowd = fixture.crowd;
  if (crowd !== "Đông" && crowd !== "Vắng" && crowd !== "Bình thường") return row;
  const mockTime = Math.floor(Date.now() / 3600000) * 3600000 - fixture.minutesAgo * 60000;
  return {
    ...row,
    amenities: row.amenities.length ? row.amenities : fixture.amenities,
    sample: {
      ...row.sample,
      itss: true,
      crowd: !row.crowd,
      phone: row.phone?.trim() ? undefined : fixture.phone,
      hours: undefined,
    },
    price,
    priceKnown: true,
    maxPrice: Math.max(price, row.maxPrice || 0),
    menu: row.menu.length ? row.menu : [{ name: fixture.dish, price }],
    hours: scenario || !row.hours?.length ? [["00:00", "23:59"]] : row.hours,
    open: scenario || !row.hours?.length ? true : row.open,
    crowd: row.crowd ?? crowd,
    crowdAt: row.crowd ? row.crowdAt : new Date(mockTime).toISOString(),
  };
}

const examples = [
  { rating: 4, body: "味付けがちょうどよく、手早い昼食にぴったりです。" },
  { rating: 5, body: "量が多く、学生にも手頃です。" },
  { rating: 3, body: "味は良好。昼は待ち時間に余裕を。" },
  { rating: 4, body: "料理は熱々。飲み物より料理が好みでした。" },
  { rating: 4, body: "量は十分。次は別の料理も試したいです。" },
];

function sampleSeed(id: string) {
  return Array.from(id).reduce(
    (hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0,
    0,
  );
}

export function sampleReviews(restaurant: Restaurant): SampleRestaurantReview[] {
  const seed = sampleSeed(restaurant.id);
  const fixture = process.env.ITSS_MOCK === "false" || process.env.CATALOG_SOURCE === "sample"
    ? undefined : classData.get(restaurant.id);
  return Array.from({ length: 3 + seed % 3 }, (_, index) => {
    const photo = fixture?.photos[index];
    const example = examples[(seed + index) % examples.length];
    const rating = fixture?.ratings[index] ?? example.rating;
    return {
      ...example,
      rating,
      ...(fixture && {
        taste: rating,
        portion: index % 2 ? Math.min(5, rating + 1) : rating,
        value: rating,
        createdAt: new Date(Date.now() - (index + 1) * 86400000).toISOString(),
      }),
      id: `sample-${restaurant.id}-${index}`,
      author: fixture?.authors[index],
      dish: photo?.dish,
      hasPhoto: !fixture || !!photo || (!fixture.photos.length && index === 0),
      image: photo ? "/itss-photos/" + photo.file : restaurant.image,
    };
  });
}

export function sampleRestaurantDetails(restaurant: Restaurant): Restaurant["sample"] {
  const sample: NonNullable<Restaurant["sample"]> = {};
  if (!restaurant.phone?.trim()) {
    const suffix = String(1 + sampleSeed(restaurant.id) % 999).padStart(3, "0");
    sample.phone = `0000 000 ${suffix}`;
  }
  if (!restaurant.hours?.length) sample.hours = [["09:00", "21:00"]];
  if (!restaurant.reviews) {
    const reviews = sampleReviews(restaurant);
    sample.rating = {
      average: Number((reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1)),
      count: reviews.length,
    };
  }
  return Object.keys(sample).length ? sample : undefined;
}
