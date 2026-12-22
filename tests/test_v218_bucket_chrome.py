"""Current inline target editor on the strategy bucket comparison."""
import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_asset_bucket_chrome import prepare


@pytest.mark.parametrize('width', [320, 390, 1280])
def test_inline_target_edit_validation_and_save(chrome_preview, width):
    _, evaluate = prepare(chrome_preview, width)
    baseline = evaluate('JSON.stringify({view:__qView,accounts:__qState.accounts,holdings:__qState.holdings})')
    evaluate('document.querySelector("[data-bucket-target=core]").click()')
    assert evaluate('!!document.querySelector(".wealth-bucket-inline-form")')
    assert not evaluate('document.getElementById("wealthBucketTargetDialog").open')
    evaluate('document.querySelector(".wealth-bucket-inline-form [name=weight]").value="90";document.querySelector(".wealth-bucket-inline-form").requestSubmit()')
    assert '100%' in evaluate('document.querySelector(".wealth-bucket-inline-form [role=status]").textContent')
    assert not evaluate('__qRequests.some(r=>r.path.endsWith("/buckets"))')
    evaluate('document.querySelector(".wealth-bucket-inline-form [name=weight]").value="30";document.querySelector(".wealth-bucket-inline-form").requestSubmit()')
    wait_for(evaluate, 'document.querySelector(".wealth-bucket-inline-form")===null && __qState.buckets[0].target===30')
    assert evaluate('__qState.buckets.map(b=>b.target)') == [30, 40, 20]
    assert baseline == evaluate('JSON.stringify({view:__qView,accounts:__qState.accounts,holdings:__qState.holdings})')
    assert evaluate('document.documentElement.scrollWidth<=innerWidth+1')


def test_inline_target_unchanged_save_closes_without_write(chrome_preview):
    _, evaluate = prepare(chrome_preview, 390)
    before = evaluate('__qRequests.length')
    evaluate('document.querySelector("[data-bucket-target=core]").click();document.querySelector(".wealth-bucket-inline-form").requestSubmit()')
    assert not evaluate('document.querySelector(".wealth-bucket-inline-form")')
    assert evaluate('__qRequests.length') == before


def test_inline_target_keyboard_uses_same_editor(chrome_preview):
    _, evaluate = prepare(chrome_preview, 390)
    evaluate('document.querySelector("[data-bucket-target=core]").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}))')
    assert evaluate('!!document.querySelector(".wealth-bucket-inline-form")')
    assert not evaluate('document.getElementById("wealthBucketTargetDialog").open')
