# NOTE: Put the pricing you want here. This is a placeholder estimator.
# You can update it later with accurate per-model pricing.
MODEL_PRICE_PER_1K_TOKENS_USD = {
    "gpt-4o-mini": 0.001,   # placeholder
    "gpt-4o": 0.005,        # placeholder
}

def estimate_cost(model: str, total_tokens: int) -> float:
    price = MODEL_PRICE_PER_1K_TOKENS_USD.get(model, 0.0)
    return round((total_tokens / 1000.0) * price, 6)
