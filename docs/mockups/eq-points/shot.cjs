const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1010, height: 400 }, deviceScaleFactor: 2 })
  for (let i = 1; i <= 5; i++) { await p.goto('file://' + process.cwd() + '/v' + i + '.html'); await p.waitForTimeout(200); await p.screenshot({ path: `option-${i}.png`, fullPage: true }) }
  await b.close()
})()
