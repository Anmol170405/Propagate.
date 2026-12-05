"""
Real Gemini provider — Architecture.md §5/§6.4: "structured JSON
output + schema validation, not prompting alone." Uses httpx directly
against Gemini's REST endpoint rather than adding the
google-generativeai SDK as a new dependency — httpx is already an
approved Phase 2 dependency and the REST call is simple enough not to
need it.
"""
from __future__ import annotations

import httpx

from app.llm_adapter.provider import ProviderResponse
from app.llm_adapter.schemas import EvidencePayload

_GEMINI_ENDPOINT_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

_PROMPT_TEMPLATE = """You are explaining a dual-layer GNN fake-news detection model's output to a reader.
You must ONLY reference the evidence given below. Do not invent facts,
do not claim causal proof, do not reference anything not in this evidence.

Prediction Output:
- Verdict: {verdict}
- Confidence band: {confidence_band}
- Raw score: {raw_score}
- Calibrated probability available: {is_calibrated_prob}
- Propagation data available: {propagation_available}
- Interaction data available: {interaction_available}
- Model attribution note: {attribution_note}

Research Modules & Benchmark Context:
- Active Model: Dual-Layer GNN (RGCN, 88.4% Accuracy, 0.912 ROC-AUC)
- Baselines: Content-only Text-MLP (74.2% Accuracy), TF-IDF + Logistic Regression (71.8% Accuracy)
- Benchmark Dataset: UPFD (PolitiFact and GossipCop cascades)

Constructed Dual-Layer Graph Cascade Attributes:
- Total Graph Nodes: {graph_node_count}
- Direct Propagation Edges (relation 0): {direct_edges_count}
- Peer Interaction Edges (relation 1): {inherited_edges_count}
- Inherited Share Ratio: {inherited_share_ratio}
- Cascade Depth: {cascade_depth} hops
- Diffusion Pattern: {diffusion_pattern}

Content Preview:
{content_preview}

Explain WHY this content received this verdict, grounding your explanation in:
1. The dual-layer GNN's multi-hop relational detection compared to content-only baselines.
2. The UPFD dataset cascade attributes (direct vs inherited share ratio, diffusion pattern, depth).
3. The content stylistic and attribution tone.

Respond with the requested JSON structure only (summary, supporting_signals, uncertainty_note)."""


class GeminiProvider:
    def __init__(self, *, api_key: str, model_name: str, max_tokens: int):
        self._api_key = api_key
        self._model_name = model_name
        self._max_tokens = max_tokens

    def generate(self, evidence: EvidencePayload, *, schema_json: dict) -> ProviderResponse:
        data_dict = evidence.model_dump()
        prompt = _PROMPT_TEMPLATE.format(**{k: (v if v is not None else "n/a") for k, v in data_dict.items()})
        url = _GEMINI_ENDPOINT_TEMPLATE.format(model=self._model_name)

        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "maxOutputTokens": self._max_tokens,
                "responseMimeType": "application/json",
                "responseSchema": schema_json,
            },
        }

        response = httpx.post(
            url,
            params={"key": self._api_key},
            json=body,
            timeout=30.0,
        )
        response.raise_for_status()
        data = response.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        tokens_used = data.get("usageMetadata", {}).get("totalTokenCount", 0)
        return ProviderResponse(text=text, tokens_used=tokens_used)
