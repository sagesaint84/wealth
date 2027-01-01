"""Focused synthetic net-worth chart geometry preview."""
import base64
import os
from pathlib import Path

import pytest
from tests.test_account_reorder_runtime import chrome_preview
from tests.test_home_three_tabs_chrome import BOOT, choose, wait_for
from tests.test_static_transport_chrome import transport_server


@pytest.mark.parametrize("width,height", [(412, 900), (750, 900), (1280, 1000)])
def test_networth_axis_layout(chrome_preview, width, height):
    call, evaluate, _ = chrome_preview
    boot = BOOT + """
    __planning.history=Array.from({length:116},(_,i)=>{
      const date=new Date(Date.UTC(2026,8,8+i)).toISOString().slice(0,10);
      const assets=2800000000+Math.round(80000000*Math.sin(i/9));
      return {date,owner:'모두',assets,debt:300000000,net_worth:assets-300000000,
        components:{domestic_stock:1200000000,real_estate:assets-1200000000},source:'manual'};
    });
    """
    call("Page.addScriptToEvaluateOnNewDocument", {"source": boot})
    call("Emulation.setDeviceMetricsOverride", {
        "width": width, "height": height, "deviceScaleFactor": 1, "mobile": width < 500,
    })
    with transport_server(True) as port:
        call("Page.navigate", {"url": f"http://127.0.0.1:{port}/#home"})
        wait_for(evaluate, '!!window.WealthUnifiedTimeseries && !!document.querySelector("#wealthHistoryPlot")')
        choose(evaluate, "history")
        wait_for(evaluate, 'document.querySelector("#wealthHistoryPlot .wealth-timeseries-html-xlabel")')
        evaluate('document.querySelector("#wealthHistoryPlot").scrollIntoView({block:"center"})')
        geometry = evaluate("""(()=>{
          const p=document.querySelector('#wealthHistoryPlot');
          const svg=p.querySelector('svg').getBoundingClientRect();
          const axis=p.querySelector('.wealth-unified-axis-section').getBoundingClientRect();
          const labels=[...p.querySelectorAll('.wealth-timeseries-html-xlabel')].map(n=>n.getBoundingClientRect());
          const zero=p.querySelector('.wealth-networth-zero-axis');
          const zeroLabel=[...p.querySelectorAll('.wealth-unified-axis-label')].find(n=>n.textContent==='0원');
          const zeroY=svg.top+Number(zero.getAttribute('y1'))/292*svg.height;
          const labelRect=zeroLabel.getBoundingClientRect();
          const debt=p.querySelector('[data-series-key="debt"]');
          const debtTop=debt.getBoundingClientRect().top;
          return {zeroError:Math.abs(zeroY-(labelRect.top+labelRect.height/2)),
            debtError:Math.abs(zeroY-debtTop),height:svg.height,top:axis.top-svg.top,bottom:axis.bottom-svg.top,
            labelTop:labels[0]?.top-svg.top,labels:labels.length,
            axis:[...p.querySelectorAll('.wealth-unified-axis-label')].map(n=>n.textContent),
            scroll:document.documentElement.scrollWidth};
        })()""")
        assert geometry["zeroError"] < 2 and geometry["debtError"] < 2, geometry
        assert abs(geometry["top"] - geometry["height"] * 18 / 292) < 3, geometry
        assert abs(geometry["bottom"] - geometry["height"] * 244 / 292) < 3, geometry
        assert geometry["labelTop"] >= geometry["bottom"], geometry
        assert geometry["labels"] >= 1 and len(geometry["axis"]) >= 3, geometry
        assert geometry["scroll"] <= width + 1, geometry
        if os.environ.get("WEALTH_NETWORTH_PREVIEW"):
            out = Path(os.environ["WEALTH_NETWORTH_PREVIEW"])
            out.mkdir(parents=True, exist_ok=True)
            png = call("Page.captureScreenshot", {"format":"png"})["data"]
            (out / f"networth-{width}.png").write_bytes(base64.b64decode(png))
