import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env") });

export type ParserMode = "local" | "vision" | "openrouter";
export type VisionProvider = "openrouter" | "nvidia";

export const isProduction =
  process.env.NODE_ENV === "production" || Boolean(process.env.RENDER);

const DEV_JWT_SECRET = "dev-secret-change-in-production";
const PLACEHOLDER_JWT_SECRETS = new Set([DEV_JWT_SECRET, "change-me-in-production"]);

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() ?? "";
  const usable = secret.length >= 32 && !PLACEHOLDER_JWT_SECRETS.has(secret);
  if (usable) return secret;
  if (isProduction) {
    throw new Error(
      "JWT_SECRET must be set to a random value of at least 32 characters in production."
    );
  }
  console.warn("JWT_SECRET not set (or too short); using an insecure development secret.");
  return DEV_JWT_SECRET;
}

export const config = {
  port: parseInt(process.env.PORT ?? "3001", 10),
  mongoUri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/zaptab",
  tesseractPath:
    process.env.TESSERACT_PATH ??
    "C:\\Program Files\\Tesseract-OCR\\tesseract.exe",
  parserMode: (process.env.PARSER_MODE ?? "vision") as ParserMode,
  openRouterApiKey: process.env.OPENROUTER_API_KEY ?? "",
  openRouterModel: process.env.OPENROUTER_MODEL ?? "openrouter/free",
  openRouterVisionModel:
    process.env.OPENROUTER_VISION_MODEL ?? "openai/gpt-4o-mini",
  openRouterMaxTokens: parseInt(process.env.OPENROUTER_MAX_TOKENS ?? "2048", 10),
  visionProvider: (process.env.VISION_PROVIDER ?? "nvidia") as VisionProvider,
  nvidiaApiKey: process.env.NVIDIA_API_KEY ?? "",
  nvidiaVisionModel:
    process.env.NVIDIA_VISION_MODEL ??
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  tempDir: process.env.TEMP_DIR ?? "temp/uploads",
  ocrDebugDir: process.env.OCR_DEBUG_DIR ?? "temp/ocr-debug",
  tempFileTtlMs: parseInt(process.env.TEMP_FILE_TTL_MS ?? "1800000", 10),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  appUrl: process.env.APP_URL ?? "",
  lanIp: process.env.LAN_IP ?? "",
  frontendPort: parseInt(process.env.FRONTEND_PORT ?? "5173", 10),
  jwtSecret: resolveJwtSecret(),
  roomExpiryMs: parseInt(process.env.ROOM_EXPIRY_HOURS ?? "24", 10) * 60 * 60 * 1000,
  clerkSecretKey: process.env.CLERK_SECRET_KEY ?? "",
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY ?? "",
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
  cloudinaryUrl: process.env.CLOUDINARY_URL ?? "",
};

export function isVisionConfigured(): boolean {
  if (config.visionProvider === "nvidia") {
    return !!config.nvidiaApiKey;
  }
  return !!config.openRouterApiKey;
}

export function getActiveVisionModel(): string {
  if (config.visionProvider === "nvidia") {
    return process.env.NVIDIA_VISION_MODEL?.trim() || config.nvidiaVisionModel;
  }
  return (
    process.env.OPENROUTER_VISION_MODEL?.trim() || config.openRouterVisionModel
  );
}

export function getModelTag(): string {
  const model = getActiveVisionModel();
  if (model.includes("/")) {
    return model;
  }
  return `${config.visionProvider}/${model}`;
}
