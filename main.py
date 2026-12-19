import logging
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

model = joblib.load("Mental_Health_Model.pkl")
TOP_COUNTRIES = {
    "Other", "India", "USA", "Canada", "Australia",
    "UK", "Germany", "Mexico", "Turkey", "France",
}

app = FastAPI(title="Mental Health Predictor")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class StudentData(BaseModel):
    age: int = Field(..., ge=10, le=100)
    gender: Literal["Male", "Female"]
    country: str
    academic_level: Literal["Undergraduate", "Graduate", "High School"]
    most_used_platform: Literal[
        "Facebook", "LinkedIn", "Instagram", "Snapchat", "Twitter",
        "YouTube", "TikTok", "LINE", "KakaoTalk", "VKontakte",
        "WhatsApp", "WeChat",
    ]
    purpose_of_use: Literal["Networking", "Education", "Entertainment", "News"]
    avg_daily_usage_hours: float = Field(..., ge=0, le=24)
    daily_unlocks: int = Field(..., ge=0)
    study_hours: float = Field(..., ge=0, le=24)
    physical_activity_hours: float = Field(..., ge=0, le=24)
    sleep_hours_per_night: float = Field(..., ge=0, le=24)
    stress_level: Literal["Medium", "Low", "Very High", "High"]


class PredictionResponse(BaseModel):
    predicted_mental_health_score: float


@app.get("/")
def greet():
    return {"message": "Welcome to Sheryians AI School Guys"}


@app.get("/model-features")
def model_features():
    features = getattr(model, "feature_names_in_", None)
    return {
        "model_type": type(model).__name__,
        "feature_names_in": features.tolist() if features is not None else None,
    }


@app.post("/predict", response_model=PredictionResponse)
def predict(data: StudentData):
    country_clean = data.country.strip()
    country_group = country_clean if country_clean in TOP_COUNTRIES else "Other"

    input_row = pd.DataFrame([{
        "Age": data.age,
        "Gender": data.gender,
        "Country": country_group,  # safer than raw unseen country if OHE errors
        "Academic_Level": data.academic_level,
        "Most_Used_Platform": data.most_used_platform,
        "Purpose_Of_Use": data.purpose_of_use,
        "Avg_Daily_Usage_Hours": data.avg_daily_usage_hours,
        "Daily_Unlocks": data.daily_unlocks,
        "Study_Hours": data.study_hours,
        "Physical_Activity_Hours": data.physical_activity_hours,
        "Sleep_Hours_Per_Night": data.sleep_hours_per_night,
        "Stress_Level": data.stress_level,
        "Grouped_country": country_group,
    }])

    # Align columns to what the fitted estimator/pipeline expects, if available
    expected_cols = getattr(model, "feature_names_in_", None)
    if expected_cols is not None:
        missing = [c for c in expected_cols if c not in input_row.columns]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Missing required model columns: {missing}",
            )
        input_row = input_row[list(expected_cols)]

    try:
        prediction = model.predict(input_row)[0]
    except Exception as exc:
        logger.exception("Prediction failed")
        raise HTTPException(
            status_code=400,
            detail=f"Model prediction error: {exc}",
        ) from exc

    return PredictionResponse(
        predicted_mental_health_score=round(float(prediction), 2)
    )