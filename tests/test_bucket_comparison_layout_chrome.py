import pytest

from tests.test_account_reorder_runtime import chrome_preview
from tests.test_asset_bucket_chrome import prepare
from tests.test_account_reorder_runtime import wait_for
from tests.test_workflow_ux_chrome import click


@pytest.mark.parametrize("width", [390, 1280])
def test_comparison_rows_and_editor(chrome_preview, width):
    _, evaluate = prepare(chrome_preview, width)
    result = evaluate("""(()=>{
      const panel=k=>document.querySelector('#wealthBucketSummary .wealth-bucket-donut[data-bucket-chart='+k+']');
      const a=panel('target'),b=panel('current');
      const rows=n=>[...n.nextElementSibling.querySelectorAll('.wealth-bucket-legend-row')];
      const x=rows(a),y=rows(b);
      return {keys:x.map(r=>r.dataset.bucketKey),other:y.map(r=>r.dataset.bucketKey),
        heights:[...x,...y].map(r=>r.getBoundingClientRect().height),
        bars:[...x,...y].every(r=>!!r.querySelector('.wealth-bucket-share-track')),
        donut:[a.getBoundingClientRect().width,b.getBoundingClientRect().width],
        purpose:!!document.querySelector('#wealthBucketRows [name=purpose]'),
        text:document.querySelector('#wealthBucketSummary').textContent.includes('범위 · 미분류 포함')};
    })()""")
    assert result["keys"] == result["other"]
    assert len(set(result["heights"])) == 1
    assert result["donut"][0] == result["donut"][1]
    assert result["bars"] and not result["purpose"] and not result["text"]


def test_inline_bucket_edit_and_current_selection(chrome_preview):
    call, evaluate = prepare(chrome_preview, 1280)
    click(call, evaluate, '.wealth-bucket-legend-row[data-bucket-chart=target][data-bucket-key=core] [data-bucket-target]')
    assert evaluate("!!document.querySelector('.wealth-bucket-inline-form')")
    evaluate("""(()=>{const f=document.querySelector('.wealth-bucket-inline-form');f.elements.bucketName.value='핵심';f.elements.weight.value='35';f.requestSubmit();})()""")
    wait_for(evaluate, "window.__qState.buckets.find(b=>b.id==='core').name==='핵심'")
    assert evaluate("window.__qState.buckets.find(b=>b.id==='core').target") == 35
    click(call, evaluate, '.wealth-bucket-legend-row[data-bucket-chart=current][data-bucket-key=core] [data-bucket-filter]')
    assert evaluate("document.querySelector('.wealth-bucket-contents h4').textContent.includes('핵심')")
