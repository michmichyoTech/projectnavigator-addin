// Check whether a value is a plain object suitable for structural validation.
// Input: any JavaScript value.
// Output: boolean.
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Check whether an object contains a given property as an array.
// Input: candidate object and property name.
// Output: boolean.
function hasArrayProperty(value, propertyName) {
  return isRecord(value) && Array.isArray(value[propertyName]);
}

// Validate the minimal structure of the prototype planning data file.
// Input: parsed JSON value.
// Output: the validated data object.
function validatePrototypeData(data) {
  if (!hasArrayProperty(data, "tasks")) {
    throw new Error("Prototype data must include a tasks array.");
  }

  if (!hasArrayProperty(data, "dependencyLinks")) {
    throw new Error("Prototype data must include a dependencyLinks array.");
  }

  return data;
}

// Load and validate the default prototype planning data file.
// Input: none.
// Output: Promise resolving to the validated planning data object.
export async function loadPrototypeData() {
  const response = await fetch("./data/prototype-data.json");

  if (!response.ok) {
    throw new Error("Prototype data source could not be loaded.");
  }

  const data = await response.json();
  return validatePrototypeData(data);
}
