import { describe, expect, it } from "vitest";

import { supportsRefraction } from "./useLiquidGlass";

describe("supportsRefraction", () => {
  it("liga só no Chromium; navegadores de iPhone ficam com o vidro fosco", () => {
    expect(supportsRefraction("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36")).toBe(true);
    for (const engine of ["Version/26.1 Mobile/15E148 Safari/604.1", "CriOS/143.0 Mobile/15E148 Safari/604.1", "EdgiOS/143.0 Mobile/15E148 Safari/604.1"]) {
      expect(supportsRefraction(`Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${engine}`)).toBe(false);
    }
    expect(supportsRefraction("Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0")).toBe(false);
  });
});
