"use strict";
const assert=require("node:assert/strict");
module.exports=async(browser,base)=>{
  for (const width of [1440,390]) {
    const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
    const errors=[];page.on("pageerror",err=>errors.push(err.message));
    try{
      await page.goto(new URL("airfields.html?campaign=normandy&field=b-1&from=1944-06-06&to=1944-06-07",base).href);
      await page.locator("#field-title").getByText("Asnelles (B-1)",{exact:true}).waitFor();
      const panels=page.locator(".date-panel");
      assert.match(await panels.nth(0).innerText(),/no earlier observation/i);
      assert.match(await panels.nth(1).innerText(),/Initial airstrip completed/i);
      const old=page.locator("#from");
      await old.fill("1944-06-08");await old.dispatchEvent("change");
      assert.ok(await page.locator("#validation").isVisible());
      await old.fill("1944-06-06");await old.dispatchEvent("change");
      await page.locator("#field-map .fsm-pin[data-station='a-1']").focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.locator("#field").inputValue(),"a-1");
      assert.equal(new URL(await page.locator("#air-photos").getAttribute("href"),base).searchParams.get("field"),"a-1");
      await page.locator("#campaign").selectOption("operation:britain-7-sep");
      assert.equal(await page.locator("#from").inputValue(),"1940-09-07");
      await page.locator("#field").selectOption("croydon");
      assert.match(await page.locator(".date-panel").first().innerText(),/Croydon/);
      await page.goto(new URL("airfields.html?campaign=bodenplatte&field=ghent&from=1945-01-01&to=1945-01-02",base).href);
      await page.waitForFunction(()=>document.querySelector("#field").value==="sint-denijs-westrem");
      await page.locator("#field-history summary").click();
      assert.ok(await page.locator("#field-history a").count()>0);
      await page.goto(new URL("airfields.html?campaign=western-missions&field=davis-fr-caen",base).href);
      await page.locator("#identity-note").getByText(/individual site and position/).waitFor();
      assert.equal(await page.locator("#field-map [data-station='davis-fr-caen']").count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,"viewport width");
      assert.deepEqual(errors,[]);
    }finally{await page.close();}
  }
  console.log("PASS airfield comparison on desktop/mobile, source links, keyboard selection, exact and absent observations, date validation, named operation links and unknown coordinates");
};
