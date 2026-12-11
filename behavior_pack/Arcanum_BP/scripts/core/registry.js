const initializers = new Map();
let initialized = false;

export function registerSystem(systemId, initializer) {
  if (typeof systemId !== "string" || systemId.length === 0) {
    throw new TypeError("systemId must be a non-empty string");
  }
  if (typeof initializer !== "function") {
    throw new TypeError("Initializer for " + systemId + " must be a function");
  }
  if (initializers.has(systemId)) {
    throw new Error("System already registered: " + systemId);
  }
  if (initialized) {
    throw new Error("Systems cannot be registered after initialization");
  }
  initializers.set(systemId, initializer);
}

export function initializeSystems(context) {
  if (initialized) return;
  initialized = true;

  for (const [systemId, initializer] of initializers) {
    try {
      initializer(context);
    } catch (error) {
      console.error("[Arcanum of the Dead] System initialization failed (" + systemId + ").", error);
    }
  }
}
