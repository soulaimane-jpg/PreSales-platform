"""Epic I-D — multi-cloud ops tools (aws.* / azure.*) offline mock-path tests.

These mirror the GCP tool tests: with no cloud credentials every tool must
degrade to a deterministic mock (status ``ok``, ``mock=True``) keyed by tenant +
inputs. The live SDK paths (boto3 / azure-*) are only exercised when creds are
present and are not covered here (no network, no creds in CI).
"""

from __future__ import annotations

import pytest

from agents.tools import build_default_tools
from agents.tools._aws_creds import reset_aws_creds_cache
from agents.tools._azure_creds import reset_azure_creds_cache

_AWS_NAMES = [
    "aws.billing",
    "aws.monitoring",
    "aws.logging",
    "aws.audit",
    "aws.iam",
    "aws.asset",
    "aws.scc",
]
_AZURE_NAMES = [
    "azure.billing",
    "azure.monitoring",
    "azure.logging",
    "azure.audit",
    "azure.iam",
    "azure.asset",
    "azure.scc",
]
_ALL = _AWS_NAMES + _AZURE_NAMES


@pytest.fixture(autouse=True)
def _no_cloud_creds(monkeypatch):
    """Guarantee the mock path: clear every AWS/Azure credential env var."""
    for var in (
        "AWS_ACCESS_KEY_ID",
        "AWS_SECRET_ACCESS_KEY",
        "AWS_SESSION_TOKEN",
        "AWS_PROFILE",
        "AWS_REGION",
        "AWS_DEFAULT_REGION",
        "AWS_ACCOUNT_ID",
        "AZURE_SUBSCRIPTION_ID",
        "AZURE_TENANT_ID",
        "AZURE_CLIENT_ID",
        "AZURE_CLIENT_SECRET",
    ):
        monkeypatch.delenv(var, raising=False)
    reset_aws_creds_cache()
    reset_azure_creds_cache()
    yield
    reset_aws_creds_cache()
    reset_azure_creds_cache()


def test_all_multicloud_tools_registered():
    tools = build_default_tools()
    for name in _ALL:
        assert name in tools, f"{name} not registered in build_default_tools()"


@pytest.mark.asyncio
@pytest.mark.parametrize("name", _ALL)
async def test_tool_degrades_to_mock_without_creds(name):
    tool = build_default_tools()[name]
    res = await tool.safe_call(tenant_id="t1", inputs={})
    assert res.status == "ok", f"{name} -> {res.status}: {res.error}"
    assert res.mock is True, f"{name} must return mock data without creds"
    assert res.tool == name
    assert res.data is not None


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["aws.billing", "azure.billing", "aws.scc", "azure.iam"])
async def test_mock_is_deterministic_per_tenant(name):
    tool = build_default_tools()[name]
    a = await tool.safe_call(tenant_id="t-a", inputs={"action": "summary"})
    b = await tool.safe_call(tenant_id="t-a", inputs={"action": "summary"})
    assert a.data == b.data


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["aws.billing", "azure.billing"])
async def test_mock_differs_across_tenants(name):
    tool = build_default_tools()[name]
    a = await tool.safe_call(tenant_id="t-a", inputs={"action": "by_service"})
    b = await tool.safe_call(tenant_id="t-b", inputs={"action": "by_service"})
    assert a.data != b.data


@pytest.mark.asyncio
async def test_aws_billing_actions_shape():
    tool = build_default_tools()["aws.billing"]
    by_service = await tool.safe_call(tenant_id="t1", inputs={"action": "by_service"})
    assert "by_service" in by_service.data and by_service.data["by_service"]
    by_account = await tool.safe_call(tenant_id="t1", inputs={"action": "by_account"})
    assert "by_account" in by_account.data
    anomalies = await tool.safe_call(tenant_id="t1", inputs={"action": "anomalies"})
    assert "anomalies" in anomalies.data


@pytest.mark.asyncio
async def test_azure_billing_resource_group_breakdown():
    tool = build_default_tools()["azure.billing"]
    rg = await tool.safe_call(tenant_id="t1", inputs={"action": "by_resource_group"})
    assert "by_resource_group" in rg.data and rg.data["by_resource_group"]


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["aws.scc", "azure.scc"])
async def test_security_findings_present(name):
    tool = build_default_tools()[name]
    res = await tool.safe_call(tenant_id="t1", inputs={"severity": "HIGH"})
    assert "findings" in res.data and isinstance(res.data["findings"], list)


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["aws.iam", "azure.iam"])
async def test_iam_risky_bindings(name):
    tool = build_default_tools()[name]
    res = await tool.safe_call(tenant_id="t1", inputs={"action": "risky_bindings"})
    assert "risky_bindings" in res.data
