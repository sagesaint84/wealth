// Synthetic client-only measurement. No network or user data is used.
const {performance} = require('node:perf_hooks');
require('../app/static/wealth-api-client.js');
global.window = {};
global.location = {origin:'http://synthetic.invalid'};

async function measure(isolated) {
  let requests = 0;
  global.fetch = async () => {
    requests++;
    await new Promise(resolve => setTimeout(resolve, 5));
    return {ok:true, status:200, json:async()=>({records:[]})};
  };
  const client = WealthApiClient.create({getStartup:()=>null, invalidateLedgerRead:()=>{}});
  const start = performance.now();
  for (let batch=0; batch<20; batch++) {
    await Promise.all(Array.from({length:50}, () => client.api('/api/actual-dividends?year=all',
      isolated ? {signal:new AbortController().signal} : {})));
  }
  return {mode:isolated?'caller-signal':'shared', requests, elapsedMs:Math.round(performance.now()-start)};
}

(async()=>{
  for (let run=1;run<=3;run++) console.log(JSON.stringify({run, results:[await measure(false),await measure(true)]}));
})().catch(error=>{console.error(error);process.exitCode=1;});
