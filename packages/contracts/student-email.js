// Shared client/server rule. Domain restriction does not prove email ownership.
function normalizeStudentEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function isStudentEmail(value) {
  return /^[^\s@]+@sis\.hust\.edu\.vn$/.test(normalizeStudentEmail(value));
}
module.exports = { normalizeStudentEmail, isStudentEmail };
