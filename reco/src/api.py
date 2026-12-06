
from contextlib import asynccontextmanager

import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request
from pydantic import BaseModel, Field

from .allergens import is_safe, respects_diets
from .data import (
    catalog_allergens,
    catalog_diet_info,
    declared_allergens,
    declared_diets,
    load_catalog,
    load_orders,
    load_users,
)
from .features.buy_again import BuyAgain
from .features.cold_start import ColdStart
from .features.picked_for_you import ContentIndex, PickedForYou
from .features.popular_usual import Usual
from .features.similar import Similar


class ColdStartRequest(BaseModel):
    user_id: str
    favorite_categories: list[str] = Field(default_factory=list)
    declared_allergens: list[str] = Field(default_factory=list)
    declared_diets: list[str] = Field(default_factory=list)
    k: int = Field(default=5, ge=1, le=50)


class SimilarRequest(BaseModel):
    user_id: str | None = None
    declared_allergens: list[str] = Field(default_factory=list)
    declared_diets: list[str] = Field(default_factory=list)
    k: int = Field(default=5, ge=1, le=50)


def build_context():
    catalog = load_catalog()
    orders = load_orders()
    users = load_users()

    all_allergens = catalog_allergens(catalog)
    user_allergens = declared_allergens(users)
    user_diets = declared_diets(users)
    product_diets = catalog_diet_info(catalog)

    product_lookup = {
        str(row["id"]): row
        for _, row in catalog.iterrows()
    }

    user_lookup = {
        str(user_id): user_id
        for user_id in users["user_id"]
    }

    content = ContentIndex(catalog)

    models = {
        "usual": Usual(half_life=5).fit(orders),
        "buy_again": BuyAgain(
            estimator="rf",
            min_proba=0.5,
        ).fit(orders, catalog),
        "picked_for_you": PickedForYou(
            mode="knn",
            content=content,
            name="item_knn",
        ).fit(orders, catalog),
        "cold_start": ColdStart(
            half_life=5,
            history_weight_c=2.0,
            use_preferences=True,
        ).fit(orders, catalog, users=users),
        "similar": content.sim,
    }

    return {
        "catalog": catalog,
        "products": product_lookup,
        "users": user_lookup,
        "all_allergens": all_allergens,
        "user_allergens": user_allergens,
        "user_diets": user_diets,
        "product_diets": product_diets,
        "models": models,
    }


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.context = build_context()
    yield
    app.state.context = None


app = FastAPI(
    title="Flowshopper Recommendations API",
    version="1.0.0",
    lifespan=lifespan,
)


def get_context(request: Request):
    context = request.app.state.context

    if context is None:
        raise HTTPException(status_code=503, detail="Models are not loaded")

    return context


def resolve_user(user_id: str, context):
    if user_id not in context["users"]:
        raise HTTPException(status_code=404, detail="User not found")

    return context["users"][user_id]


def resolve_product(product_id: str, context):
    if product_id not in context["products"]:
        raise HTTPException(status_code=404, detail="Product not found")

    return context["products"][product_id]


def get_preferences(user_id, context, extra_allergens=None, extra_diets=None):
    allergens = set(context["user_allergens"].get(user_id, frozenset()))
    diets = set(context["user_diets"].get(user_id, frozenset()))

    allergens.update(extra_allergens or [])
    diets.update(extra_diets or [])

    return frozenset(allergens), frozenset(diets)


def filter_recommendations(ranked, context, allergens, diets, k):
    output = []

    for product_id, reason in ranked:
        product_key = str(product_id)
        product = context["products"].get(product_key)

        if product is None:
            continue

        stock = product.get("stock")

        if stock is not None and pd.notna(stock) and float(stock) <= 0:
            continue

        if allergens and not is_safe(
            context["all_allergens"].get(product_id),
            allergens,
        ):
            continue

        if diets:
            category, labels = context["product_diets"].get(
                product_id,
                (None, None),
            )

            if not respects_diets(category, labels, diets):
                continue

        output.append((product_id, reason))

        if len(output) >= k:
            break

    return output


def format_recommendations(ranked, context, scores=None):
    output = []

    for product_id, reason in ranked:
        product = context["products"].get(str(product_id))

        if product is None:
            continue

        item = {
            "product_id": product_id,
            "name": str(product["name"]),
            "category": str(product["category"]),
            "reason": reason,
        }

        for field in ("subcategory", "price_bells", "stock"):
            if field in product.index:
                value = product[field]

                if pd.isna(value):
                    value = None
                elif hasattr(value, "item"):
                    value = value.item()

                item[field] = value

        if scores is not None:
            item["confidence"] = scores.get(product_id)

        output.append(item)

    return output


def recommendation_response(
    user_id,
    feature,
    ranked,
    context,
    scores=None,
):
    return {
        "user_id": user_id,
        "feature": feature,
        "count": len(ranked),
        "recommendations": format_recommendations(
            ranked,
            context,
            scores,
        ),
    }


@app.get("/health")
def health(request: Request):
    context = request.app.state.context

    return {
        "status": "ok" if context is not None else "loading",
        "models_loaded": context is not None,
    }


@app.get("/recommendations/{user_id}/usual")
def usual_recommendations(
    user_id: str,
    request: Request,
    k: int = Query(default=5, ge=1, le=50),
):
    context = get_context(request)
    resolved_id = resolve_user(user_id, context)

    allergens, diets = get_preferences(resolved_id, context)

    model = context["models"]["usual"]
    ranked = filter_recommendations(
        model.rank(resolved_id),
        context,
        allergens,
        diets,
        k,
    )

    return recommendation_response(
        user_id,
        "usual",
        ranked,
        context,
    )


@app.get("/recommendations/{user_id}/buy-again")
def buy_again_recommendations(
    user_id: str,
    request: Request,
    k: int = Query(default=5, ge=1, le=50),
):
    context = get_context(request)
    resolved_id = resolve_user(user_id, context)

    allergens, diets = get_preferences(resolved_id, context)

    model = context["models"]["buy_again"]

    ranked = filter_recommendations(
        model.rank(resolved_id),
        context,
        allergens,
        diets,
        k,
    )

    scores = {
        product_id: probability
        for product_id, probability, _ in model.scored(resolved_id)
    }

    return recommendation_response(
        user_id,
        "buy_again",
        ranked,
        context,
        scores,
    )


@app.get("/recommendations/{user_id}/picked-for-you")
def picked_for_you_recommendations(
    user_id: str,
    request: Request,
    k: int = Query(default=5, ge=1, le=50),
):
    context = get_context(request)
    resolved_id = resolve_user(user_id, context)

    allergens, diets = get_preferences(resolved_id, context)

    model = context["models"]["picked_for_you"]

    ranked = filter_recommendations(
        model.rank(resolved_id),
        context,
        allergens,
        diets,
        k,
    )

    return recommendation_response(
        user_id,
        "picked_for_you",
        ranked,
        context,
    )


@app.post("/recommendations/cold-start")
def cold_start_recommendations(
    payload: ColdStartRequest,
    request: Request,
):
    context = get_context(request)

    resolved_id = context["users"].get(
        payload.user_id,
        payload.user_id,
    )

    allergens, diets = get_preferences(
        resolved_id,
        context,
        payload.declared_allergens,
        payload.declared_diets,
    )

    favorites = payload.favorite_categories or None

    model = context["models"]["cold_start"]

    ranked = filter_recommendations(
        model.rank(resolved_id, favorites=favorites),
        context,
        allergens,
        diets,
        payload.k,
    )

    return recommendation_response(
        payload.user_id,
        "cold_start",
        ranked,
        context,
    )


@app.post("/products/{product_id}/similar")
def similar_products(
    product_id: str,
    payload: SimilarRequest,
    request: Request,
):
    context = get_context(request)
    product = resolve_product(product_id, context)

    user_id = None
    allergens = frozenset(payload.declared_allergens)
    diets = frozenset(payload.declared_diets)

    if payload.user_id:
        user_id = context["users"].get(payload.user_id)

        if user_id is not None:
            saved_allergens, saved_diets = get_preferences(
                user_id,
                context,
                payload.declared_allergens,
                payload.declared_diets,
            )

            allergens = saved_allergens
            diets = saved_diets

    model = context["models"]["similar"]

    ranked = model.rank(
        product["id"],
        declared_allergens=allergens,
        declared_diets=diets,
    )

    ranked = ranked[:payload.k]

    return {
        "product_id": product["id"],
        "product_name": str(product["name"]),
        "feature": "similar",
        "count": len(ranked),
        "recommendations": format_recommendations(
            ranked,
            context,
        ),
    }
