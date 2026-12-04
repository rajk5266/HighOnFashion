import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const IMAGE_PREFIX = "product/";
const CATALOGUE_PATH = path.join(ROOT, "src/data/catalogue.json");
const OUTPUT_PATH = path.join(ROOT, "src/data/products.json");
const CMS_PATH = path.join(ROOT, "local-cms/data/products.json");
const DEFAULT_PUBLIC_BASE = "https://static.highonfashion.in";

async function loadLocalEnvFiles() {
  for (const rel of ["local-cms/.env", ".env"]) {
    try {
      const text = await fs.readFile(path.join(ROOT, rel), "utf8");
      for (const line of text.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq === -1) continue;
        const key = trimmed.slice(0, eq).trim();
        if (!key || process.env[key] !== undefined) continue;
        let value = trimmed.slice(eq + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        process.env[key] = value;
      }
    } catch {
      // optional local env files
    }
  }
}

function publicBase() {
  return (
    process.env.PUBLIC_IMAGE_BASE_URL ||
    process.env.R2_PUBLIC_DOMAIN ||
    DEFAULT_PUBLIC_BASE
  ).replace(/\/$/, "");
}

export function toProductKey(pathOrUrl) {
  if (!pathOrUrl) return "";
  let value = String(pathOrUrl);
  try {
    if (value.startsWith("http")) value = new URL(value).pathname;
  } catch {
    // keep value
  }
  value = value.replace(/^\//, "");
  if (!value.startsWith(IMAGE_PREFIX)) value = `${IMAGE_PREFIX}${value}`;
  return value;
}

export function toRelativeProductPath(pathOrUrl) {
  const key = toProductKey(pathOrUrl);
  return key ? `/${key}` : "";
}

export function toPublicImageUrl(pathOrUrl) {
  if (!pathOrUrl) return "";
  if (String(pathOrUrl).startsWith("http")) return pathOrUrl;
  const key = toProductKey(pathOrUrl);
  const base = publicBase();
  return base ? `${base}/${key}` : `/${key}`;
}

async function readJsonArray(filePath) {
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

async function listR2ProductKeys() {
  if (
    !process.env.R2_ACCOUNT_ID ||
    !process.env.R2_ACCESS_KEY_ID ||
    !process.env.R2_SECRET_ACCESS_KEY ||
    !process.env.R2_BUCKET_NAME
  ) {
    return [];
  }

  let S3Client;
  let ListObjectsV2Command;
  try {
    ({ S3Client, ListObjectsV2Command } = await import("@aws-sdk/client-s3"));
  } catch {
    return [];
  }

  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });

  try {
    const keys = [];
    let token;
    do {
      const response = await s3.send(
        new ListObjectsV2Command({
          Bucket: process.env.R2_BUCKET_NAME,
          Prefix: IMAGE_PREFIX,
          ContinuationToken: token,
        }),
      );
      for (const object of response.Contents || []) {
        if (object.Key && !object.Key.endsWith("/")) keys.push(object.Key);
      }
      token = response.IsTruncated ? response.NextContinuationToken : undefined;
    } while (token);
    return keys;
  } finally {
    s3.destroy();
  }
}

function sortProductKeys(keys) {
  return [...keys].sort((a, b) => {
    const aMain = a.includes("-main.") ? 0 : 1;
    const bMain = b.includes("-main.") ? 0 : 1;
    return aMain - bMain || a.localeCompare(b, undefined, { numeric: true });
  });
}

function imagesForProduct(product, r2Keys) {
  const slug = product.slug || "";
  const matched = sortProductKeys(
    r2Keys.filter((key) => {
      const filename = key.slice(IMAGE_PREFIX.length);
      return (
        filename === `${slug}-main.webp` || filename.startsWith(`${slug}-`)
      );
    }),
  );

  if (matched.length) {
    const relative = matched.map((key) => `/${key}`);
    const main =
      relative.find((item) => item.includes("-main.")) || relative[0];
    return {
      main,
      additional: relative.filter((item) => item !== main),
    };
  }

  return {
    main: toRelativeProductPath(product.images?.main),
    additional: (product.images?.additional || []).map(toRelativeProductPath),
  };
}

export async function generateProductCatalogue({ logger } = {}) {
  await loadLocalEnvFiles();

  const fromCatalogue = await readJsonArray(CATALOGUE_PATH);
  const fromCms = await readJsonArray(CMS_PATH);
  const source = fromCatalogue ?? fromCms ?? [];

  let r2Keys = [];
  try {
    r2Keys = await listR2ProductKeys();
    if (r2Keys.length) {
      logger?.info?.(`Fetched ${r2Keys.length} image URLs from product/`);
    } else {
      logger?.info?.(
        `Using catalogue image paths with base ${publicBase()}`,
      );
    }
  } catch (error) {
    logger?.warn?.(
      `Could not list R2 objects under product/: ${error.message}`,
    );
  }

  const generated = source.map((product) => {
    const images = imagesForProduct(product, r2Keys);
    return {
      id: product.id || product.slug,
      title: product.title,
      slug: product.slug,
      price: Number(product.price),
      collectionId: product.collectionId,
      size: product.size,
      category: product.category,
      gender: product.gender,
      condition: product.condition,
      images: {
        main: toPublicImageUrl(images.main),
        additional: images.additional.map(toPublicImageUrl).filter(Boolean),
      },
    };
  });

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(generated, null, 2)}\n`);
  return generated;
}
