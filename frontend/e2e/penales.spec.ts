import { expect, test } from "@playwright/test";

test.describe("Tanda de Penales CR v4.1 E2E", () => {
  test("renders 2.5D stadium pitch, Modo Keylor #1 NAVAS jersey, night rain FX, and Clubhouse sections without runtime errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Tanda de Penales CR" })
    ).toBeVisible();
    await expect(page.locator("svg.flash-pitch-svg")).toBeVisible();

    // Switch to Modo Keylor and verify bespoke #1 NAVAS goalkeeper renders
    await page.getByRole("button", { name: /Keylor 1\.5×/i }).click();
    await expect(page.locator("svg.flash-pitch-svg")).toContainText("NAVAS");

    // Toggle Night Rain FX and Sunset Lighting
    const rainBtn = page.getByRole("button", {
      name: /Activar lluvia nocturna/i,
    });
    await rainBtn.click();
    await expect(page.locator(".stadium-rain-layer")).toBeVisible();

    const sunsetBtn = page.getByRole("button", {
      name: /Cambiar a atardecer en La Sabana/i,
    });
    await sunsetBtn.click();
    await expect(
      page.getByRole("button", { name: /Cambiar a noche cerrada/i })
    ).toBeVisible();

    // Verify below-the-fold Clubhouse sections & compact Social Tabs
    await expect(
      page.getByRole("heading", { name: /Vitrina del Jugador/i })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Top 5/i })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Lobby de Duelos 1v1 Abiertos/i })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Actividad en Cadena/i })
    ).toBeVisible();

    // Switch Clubhouse tab to Commit-Reveal Reto Keylor 1v1
    await page
      .getByRole("tab", { name: /Reto Keylor 1v1 \(Commit-Reveal\)/i })
      .click();
    await expect(
      page.getByRole("heading", { name: /Reto Keylor 1v1/i })
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("plays a full 5-kick Práctica Libre shootout via keyboard, triggers 5th-kick drama, opens PNG summary modal, and closes on Escape", async ({
    page,
  }) => {
    // Emulate reduced motion so shots resolve swiftly & deterministically
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    // Wait for pitch to be interactive
    await expect(page.locator("svg.flash-pitch-svg")).toBeVisible();

    // Take 5 kicks across all 5 zones (keys 1..5 + Space)
    const zoneKeys = ["1", "2", "3", "4", "5"];
    for (let i = 0; i < zoneKeys.length; i++) {
      if (i === 4) {
        await expect(page.locator(".fifth-kick-drama-pill")).toBeVisible({
          timeout: 6000,
        });
      }
      await page.keyboard.press(zoneKeys[i]);
      await page.keyboard.press("Space");
      // Wait for scorebug bulb #i+1 to leave pending state
      await expect(
        page.locator(".scorebug-balls .ball-bulb").nth(i)
      ).not.toHaveClass(/ball-bulb--pending/, { timeout: 6000 });
      // Wait cleanly for the shot animation to finish (Replay button & tactical net heatmap appear when idle)
      if (i < 4) {
        await expect(page.locator(".btn-stage-replay")).toBeVisible({
          timeout: 6000,
        });
        await expect(page.locator(".tactical-net-heatmap")).toBeVisible();
      }
    }

    // MatchSummaryModal opens automatically after kick #5
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 8000 });
    await expect(
      dialog.getByRole("button", { name: /Descargar PNG/i })
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: /Copiar texto/i })
    ).toBeVisible();

    // Closing via Escape works cleanly
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("mobile viewport (390x844) renders cleanly with zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.locator("svg.flash-pitch-svg")).toBeVisible();

    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowPx).toBeLessThanOrEqual(2);
  });
});
