"use strict";
const assert = require("node:assert/strict");
module.exports = async function(browser,base) {
  for (const width of [1440,390]) {
    const page = await browser.newPage({viewport:{width,height:900},isMobile:width < 500,hasTouch:width < 500});
    const errors = [];
    page.on("pageerror",error => errors.push(error.message));
    const visit = q => page.goto(new URL("aerial-comparison.html"+q,base).href);
    try {
      await visit("?campaign=marketgarden");
      await page.locator("#plate-title").getByText(/Wolfheze/).waitFor();
      await page.waitForFunction(()=>[...document.querySelectorAll("#frame img")].every(i => i.complete && i.naturalWidth > 0));
      if (width === 1440) {
        const imagePairs = await page.evaluate(async () => {
          async function dimensions(url) {
            const img = new Image();
            img.src = url;
            await img.decode();
            return [img.naturalWidth,img.naturalHeight];
          }
          return Promise.all(window.AtlasAerialPhotos.plates.map(async p => ({
            photo:await dimensions(p.image), map:await dimensions(p.map)
          })));
        });
        for (const pair of imagePairs) {
          assert.deepEqual(pair.photo,pair.map,"identical pixel grid for both layers");
          assert.equal(pair.photo[0]*2,pair.photo[1]*3,"3:2 display frame");
        }
      }
      const range = page.locator("#curtain");
      await range.focus(); await range.press("End");
      assert.equal(await range.inputValue(),"100");
      assert.equal(await page.locator("#map-label").isVisible(),false);
      await range.press("Home"); assert.equal(await range.inputValue(),"0");
      const frame = page.locator("#frame");
      await frame.scrollIntoViewIfNeeded();
      const bounds = await frame.boundingBox();
      const pos = {x:Math.round(bounds.width * .72),y:Math.round(bounds.height * .6)};
      if (width < 500) await frame.tap({position:pos}); else await frame.click({position:pos});
      assert.ok(Math.abs(Number(await range.inputValue())-72) <= 1);
      await page.locator("#source-details summary").click();
      assert.match(await page.locator("#photo-source a").innerText(),/16 Squadron RAF/);
      await visit("?campaign=normandy&operation=cobra&moment=2");
      assert.match(await page.locator("#plate-title").innerText(),/Avranches/);
      const backToOperation = new URL(await page.locator("#atlas-back").getAttribute("href"));
      assert.equal(backToOperation.searchParams.get("playback"),"cobra");
      assert.equal(backToOperation.searchParams.get("moment"),"2");
      await visit("?campaign=normandy&operation=unknown-dated-scope");
      assert.ok(await page.locator("#gap").isVisible());
      await page.locator("#related-link").click();
      assert.equal(new URL(page.url()).searchParams.get("campaign"),"normandy");
      await visit("?field=helsinki-malmi");
      assert.match(await page.locator("#plate-title").innerText(),/Malmi/);
      assert.match(await page.locator("#map-label").innerText(),/present/);
      assert.match(await page.locator("#atlas-back").getAttribute("href"),/airfields\.html\?.*field=helsinki-malmi/);
      await visit("?campaign=normandy&field=a-3");
      assert.match(await page.locator("#context").innerText(),/18 August 1942/);
      const landmark = page.locator("#landmark-choices button").first();
      await landmark.focus();
      await landmark.press("Enter");
      assert.equal(await landmark.getAttribute("aria-pressed"),"true");
      assert.ok(await page.locator("#landmark-pin").isVisible());
      await landmark.press("Enter");
      assert.equal(await page.locator("#landmark-pin").isVisible(),false);
      await visit("?campaign=bagration");
      await page.locator("#source-details summary").click();
      assert.ok(await page.locator("#additional-sources a[href*='govdata.de/dl-de/by-2-0']").isVisible());
      await visit("?campaign=arctic-convoys&photo=wolfheze-gliders");
      assert.ok(await page.locator("#gap").isVisible());
      assert.equal(await page.locator("#comparison").isVisible(),false);
      await page.locator("#other-photos").click();
      assert.ok(await page.locator("#plate option").count() >= 3);
      await page.locator("#plate").selectOption("helsinki-harbour");
      assert.match(page.url(),/[?&]photo=helsinki-harbour/);
      await page.goBack();
      assert.equal(await page.locator("#plate").inputValue(),"wolfheze-gliders");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
      assert.deepEqual(errors,[]);
    } finally {await page.close();}
  }
  console.log("PASS desktop/mobile image layers, matching field and campaign, scope gap, archive link, keyboard/touch curtain and browser history.");
};
