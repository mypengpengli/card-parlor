'use strict';
const assert=require('node:assert/strict');
module.exports=async function mockConfig(page,config){
  await page.route('**/douxian/',async route=>{
    const response=await route.fetch();
    const html=await response.text();
    const body=html.replace(/<script data-unit="tap-config\.js">[\s\S]*?<\/script>/,
      '<script>window.DouxianConfig='+JSON.stringify(config)+'</script>');
    assert.notEqual(body,html);
    await route.fulfill({response,body});
  });
};
