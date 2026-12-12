import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function createAjvInstance() {
  try {
    const Ajv2020 = require("ajv/dist/2020");
    const addFormats = require("ajv-formats");

    const AjvConstructor = Ajv2020.default ?? Ajv2020;
    const addFormatsPlugin = addFormats.default ?? addFormats;

    const ajv = new AjvConstructor({
      allErrors: true,
      strict: true,
      validateFormats: true,
      allowUnionTypes: false
    });

    addFormatsPlugin(ajv);

    return ajv;
  } catch (error) {
    throw new Error(
      `Validation dependencies are unavailable: ${error.message}`,
      { cause: error }
    );
  }
}

export function validateBody(schema) {
  if (
    !schema ||
    typeof schema !== "object" ||
    Array.isArray(schema)
  ) {
    throw new TypeError("A JSON Schema object is required.");
  }

  const ajv = createAjvInstance();
  const validate = ajv.compile(schema);

  return function aiValidationMiddleware(req, res, next) {
    if (!validate(req.body)) {
      const details = (validate.errors ?? []).map((item) => ({
        path: item.instancePath ?? "",
        message: item.message ?? "Invalid value."
      }));

      return res.status(400).json({
        error: "Invalid request body.",
        details
      });
    }

    return next();
  };
}

export default Object.freeze({
  validateBody
});
