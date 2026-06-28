import pytest

from agents.tools import build_default_tools


@pytest.mark.asyncio
async def test_every_tool_safe_call_returns_envelope():
    tools = build_default_tools()
    assert tools, "no tools registered"
    for name, tool in tools.items():
        result = await tool.safe_call(tenant_id="t1", inputs={})
        assert result.status in {
            "ok",
            "not_configured",
            "error",
        }, f"{name} returned {result.status}"
        assert result.tool == name
        # No real cloud credentials in CI → live cloud tools must degrade to mock
        if name.startswith(("gcp.", "aws.", "azure.", "github.")) and result.status == "ok":
            # In CI we don't have creds, but should still return mock data.
            assert result.mock is True, f"{name} returned non-mock without creds"


@pytest.mark.asyncio
async def test_disabled_tool_returns_not_configured(monkeypatch):
    monkeypatch.setenv("TOOL_GCP_BILLING_ENABLED", "0")
    from agents.settings import reset_settings_cache

    reset_settings_cache()
    from agents.tools.gcp_billing import GcpBillingTool

    t = GcpBillingTool()
    out = await t.safe_call(tenant_id=None, inputs={})
    assert out.status == "not_configured"


@pytest.mark.asyncio
async def test_mock_data_deterministic_per_tenant():
    tools = build_default_tools()
    dns = tools["dns"]
    r1 = await dns.safe_call(
        tenant_id="t-a", inputs={"action": "resolve", "hostname": "api.example.com"}
    )
    r2 = await dns.safe_call(
        tenant_id="t-a", inputs={"action": "resolve", "hostname": "api.example.com"}
    )
    assert r1.data == r2.data, "mock output should be deterministic"


@pytest.mark.asyncio
async def test_mock_data_differs_across_tenants():
    tools = build_default_tools()
    dns = tools["dns"]
    a = await dns.safe_call(
        tenant_id="t-a", inputs={"action": "resolve", "hostname": "api.example.com"}
    )
    b = await dns.safe_call(
        tenant_id="t-b", inputs={"action": "resolve", "hostname": "api.example.com"}
    )
    # Different tenant → different deterministic shape (very high probability).
    assert a.data != b.data
