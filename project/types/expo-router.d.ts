// Type declaration to fix expo-router module resolution
// Redirects to the actual module file in build/index.d.ts
declare module "expo-router" {
  export * from "expo-router/build/index";
}
