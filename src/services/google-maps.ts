// Compatibility shim.
//
// The implementation moved to ./maps so the Google and OpenStreetMap providers
// can be selected at runtime. Existing imports of '@/services/google-maps'
// continue to work unchanged.
export * from './maps';
