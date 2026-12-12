/**
 * MedOrbits -- OpenAI OpenAPI Specification Downloader
 * File: /openai/scripts/download-openapi.js
 *
 * Purpose:
 * - Download the official OpenAI OpenAPI specification.
 * - Follow a limited number of safe HTTPS redirects.
 * - Validate HTTP responses and downloaded content.
 * - Enforce download timeout and maximum file size.
 * - Validate the OpenAPI document header.
 * - Write through a temporary file.
 * - Atomically replace the destination file.
 * - Preserve the existing specification if downloading fails.
 *
 * Runtime:
 * - Node.js >= 22
 * - ES Modules
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { URL, fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONFIG = Object.freeze({
  source:
    "https://raw.githubusercontent.com/openai/openai-openapi/main/openapi.yaml",

  destination: path.resolve(
    __dirname,
    "../openapi.yaml"
  ),

  timeoutMs: 30_000,

  maxRedirects: 5,

  maxDownloadBytes: 20 * 1024 * 1024,

  userAgent: "MedOrbits-OpenAPI-Updater/2.0",

  allowedHosts: new Set([
    "raw.githubusercontent.com"
  ]),

  allowedRedirectHosts: new Set([
    "raw.githubusercontent.com"
  ])
});

const REDIRECT_STATUS_CODES = new Set([
  301,
  302,
  303,
  307,
  308
]);

/**
 * Validate a download URL.
 *
 * Only HTTPS URLs on explicitly allowed hosts are accepted.
 *
 * @param {string | URL} input
 * @returns {URL}
 */
function validateUrl(input) {
  const url = input instanceof URL
    ? input
    : new URL(input);

  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS downloads are permitted.");
  }

  if (url.username || url.password) {
    throw new Error("Download URLs must not contain credentials.");
  }

  if (url.port && url.port !== "443") {
    throw new Error("Non-standard HTTPS ports are not permitted.");
  }

  if (!CONFIG.allowedHosts.has(url.hostname)) {
    throw new Error(
      `Download host is not permitted: ${url.hostname}`
    );
  }

  return url;
}

/**
 * Download a resource over HTTPS.
 *
 * Redirects are restricted to explicitly permitted HTTPS hosts.
 *
 * @param {string | URL} input
 * @param {number} redirectCount
 * @returns {Promise<Buffer>}
 */
function download(input, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    let url;

    try {
      url = validateUrl(input);
    } catch (error) {
      reject(error);
      return;
    }

    if (redirectCount > CONFIG.maxRedirects) {
      reject(new Error("Too many redirects."));
      return;
    }

    const request = https.get(
      url,
      {
        headers: {
          "User-Agent": CONFIG.userAgent,
          Accept: "application/yaml, text/yaml, text/plain;q=0.9, */*;q=0.1"
        }
      },
      (response) => {
        const statusCode = response.statusCode ?? 0;

        if (REDIRECT_STATUS_CODES.has(statusCode)) {
          const location = response.headers.location;

          response.resume();

          if (!location) {
            reject(new Error("Redirect has no location header."));
            return;
          }

          let nextUrl;

          try {
            nextUrl = new URL(location, url);
            validateUrl(nextUrl);

            if (
              !CONFIG.allowedRedirectHosts.has(nextUrl.hostname)
            ) {
              throw new Error(
                `Redirect host is not permitted: ${nextUrl.hostname}`
              );
            }
          } catch (error) {
            reject(error);
            return;
          }

          download(nextUrl, redirectCount + 1)
            .then(resolve)
            .catch(reject);

          return;
        }

        if (statusCode !== 200) {
          response.resume();

          reject(
            new Error(
              `Download failed with HTTP ${statusCode}.`
            )
          );

          return;
        }

        const declaredLength = Number(
          response.headers["content-length"]
        );

        if (
          Number.isFinite(declaredLength) &&
          declaredLength > CONFIG.maxDownloadBytes
        ) {
          response.destroy();

          reject(
            new Error("Downloaded specification exceeds the size limit.")
          );

          return;
        }

        const chunks = [];
        let totalBytes = 0;
        let settled = false;

        function fail(error) {
          if (settled) return;

          settled = true;
          response.destroy();
          reject(error);
        }

        response.on("data", (chunk) => {
          totalBytes += chunk.length;

          if (totalBytes > CONFIG.maxDownloadBytes) {
            fail(
              new Error("Downloaded specification exceeds the size limit.")
            );

            return;
          }

          chunks.push(chunk);
        });

        response.on("end", () => {
          if (settled) return;

          settled = true;
          resolve(Buffer.concat(chunks));
        });

        response.on("error", (error) => {
          fail(error);
        });

        response.on("aborted", () => {
          fail(new Error("Download response was aborted."));
        });
      }
    );

    request.setTimeout(CONFIG.timeoutMs, () => {
      request.destroy(
        new Error(
          `Download timed out after ${CONFIG.timeoutMs} ms.`
        )
      );
    });

    request.on("error", reject);
  });
}

/**
 * Validate downloaded OpenAPI YAML content.
 *
 * This performs basic structural checks, not full YAML parsing.
 *
 * @param {string} content
 * @returns {{ openapiVersion: string, title: string | null }}
 */
function validateSpecification(content) {
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("Downloaded specification is empty.");
  }

  if (content.includes("\u0000")) {
    throw new Error("Downloaded specification contains invalid binary data.");
  }

  const openapiMatch = content.match(
    /^openapi:\s*["']?(3\.\d+\.\d+)["']?\s*(?:#.*)?$/m
  );

  if (!openapiMatch) {
    throw new Error(
      "Downloaded content does not appear to be an OpenAPI 3 specification."
    );
  }

  const infoMatch = content.match(
    /^info:\s*(?:#.*)?\r?\n([\s\S]*?)(?=^\S|\s*$)/m
  );

  if (!infoMatch) {
    throw new Error("OpenAPI info section is missing.");
  }

  const titleMatch = infoMatch[1].match(
    /^\s{2}title:\s*.+$/m
  );

  const versionMatch = infoMatch[1].match(
    /^\s{2}version:\s*.+$/m
  );

  if (!titleMatch || !versionMatch) {
    throw new Error(
      "OpenAPI info section must include title and version."
    );
  }

  return {
    openapiVersion: openapiMatch[1],
    title: titleMatch[0]
      .replace(/^\s{2}title:\s*/, "")
      .trim()
      .replace(/^(['"])(.*)\1$/, "$2")
  };
}

/**
 * Write downloaded content to a temporary file.
 *
 * @param {Buffer} data
 * @returns {string}
 */
function writeTemporaryFile(data) {
  const destinationDirectory = path.dirname(
    CONFIG.destination
  );

  fs.mkdirSync(destinationDirectory, {
    recursive: true
  });

  const temporaryPath =
    `${CONFIG.destination}.${process.pid}.tmp`;

  const fileDescriptor = fs.openSync(
    temporaryPath,
    "w",
    0o644
  );

  try {
    fs.writeFileSync(fileDescriptor, data);
    fs.fsyncSync(fileDescriptor);
  } catch (error) {
    fs.closeSync(fileDescriptor);

    try {
      fs.rmSync(temporaryPath, { force: true });
    } catch {
      // Preserve the original write error.
    }

    throw error;
  }

  fs.closeSync(fileDescriptor);

  return temporaryPath;
}

/**
 * Replace the destination using the validated temporary file.
 *
 * @param {string} temporaryPath
 */
function replaceDestination(temporaryPath) {
  fs.renameSync(
    temporaryPath,
    CONFIG.destination
  );
}

/**
 * Main downloader.
 */
async function main() {
  let temporaryPath = null;

  try {
    console.log("MedOrbits -- OpenAPI Specification Downloader");
    console.log("============================================");

    console.log(`Source: ${CONFIG.source}`);

    const data = await download(CONFIG.source);
    const content = data.toString("utf8");

    const metadata = validateSpecification(content);

    temporaryPath = writeTemporaryFile(data);

    replaceDestination(temporaryPath);
    temporaryPath = null;

    console.log("\nDownload completed successfully.");
    console.log(`Destination: ${CONFIG.destination}`);
    console.log(`OpenAPI version: ${metadata.openapiVersion}`);
    console.log(`API title: ${metadata.title}`);
    console.log(`Downloaded size: ${data.length} bytes`);
  } catch (error) {
    if (temporaryPath) {
      try {
        fs.rmSync(temporaryPath, {
          force: true
        });
      } catch {
        // Ignore cleanup errors.
      }
    }

    console.error("\nOpenAPI download failed:");

    console.error(
      error instanceof Error
        ? error.message
        : String(error)
    );

    process.exitCode = 1;
  }
}

main();
