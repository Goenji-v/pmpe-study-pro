import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:4187";
export default defineConfig({
  testDir: "./testes-locais",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: { baseURL, serviceWorkers: "block", trace: "off", video: "off", screenshot: "off" },
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 4187 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 5"] } },
  ],
});
