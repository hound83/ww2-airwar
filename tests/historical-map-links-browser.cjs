"use strict";
const assert = require("node:assert/strict");
module.exports = async function(browser,base) {
  for (const width of [1440,390]) {
    const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
    try {
      await page.goto(new URL("grand-air-war-v80.html#operation=cobra&step=1",base).href);
      const entry=page.locator("#open-map-coverage");
      await page.waitForFunction(()=>document.querySelector("#open-map-coverage")?.href.includes("operation=cobra"));
      assert.match(await page.locator("#open-airfield-dates").getAttribute("href"),/campaign=normandy&operation=cobra/);
      assert.match(await page.locator("#open-aerial-photos").getAttribute("href"),/operation=cobra/);
      await entry.click();
      await page.waitForFunction(()=>document.activeElement?.id==="operation-cobra");
      assert.match(await page.locator("#operation-cobra").innerText(),/Cobra/i);
      const dutchURL = new URL(await page.getByRole("link",{name:"Nederlands"}).evaluate(a=>a.href));
      assert.equal(dutchURL.searchParams.get("operation"),"cobra","switching report language retains the chosen operation");
      await page.locator("#scope").selectOption("fields");
      await page.locator("#search").fill("Helsinki–Malmi");
      const hits=page.locator("tbody tr:visible");
      assert.equal(await hits.count(),1);
      const airfieldUrl = new URL(await hits.getByRole("link",{name:"Compare dates"}).evaluate(a=>a.href));
      assert.equal(airfieldUrl.searchParams.get("field"),"helsinki-malmi");
      await page.locator("#search").fill("no-such-airfield-xyz");
      assert.equal(await hits.count(),0);
      await page.locator("#reset").click();
      assert.equal(await page.locator('[data-kind="campaigns"] tbody tr:visible').count(),42);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    } finally {await page.close();}
  }
  console.log("PASS contextual map links, complete coverage report and mobile filters");
};
