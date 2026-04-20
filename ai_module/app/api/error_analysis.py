from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import subprocess
import json
import os

router = APIRouter(prefix="/error-analysis", tags=["error-analysis"])

class ErrorAnalysisRequest(BaseModel):
    job_name: str
    job_id: str
    error_log: str
    command: Optional[str] = None
    schedule: Optional[str] = None

class ErrorClassification(BaseModel):
    error_type: str
    severity: str
    category: str

class RootCauseAnalysis(BaseModel):
    primary_cause: str
    contributing_factors: List[str]
    confidence_score: float

class ImmediateFix(BaseModel):
    priority: str
    action: str
    description: str
    estimated_time: str

class PreventionStrategy(BaseModel):
    strategy: str
    implementation: str
    long_term_benefit: str

class ErrorAnalysisResponse(BaseModel):
    error_classification: ErrorClassification
    root_cause_analysis: RootCauseAnalysis
    immediate_fixes: List[ImmediateFix]
    prevention_strategies: List[PreventionStrategy]
    monitoring_recommendations: List[str]

@router.post("/analyze", response_model=ErrorAnalysisResponse)
async def analyze_error(request: ErrorAnalysisRequest):
    """
    Analyze cron job errors using AI and provide actionable suggestions
    """
    try:
        # Path to the error analyzer script
        script_path = "/home/jenson/Documents/Cronitor/python_tool/error_analyzer.py"
        
        if not os.path.exists(script_path):
            raise HTTPException(status_code=404, detail="Error analyzer script not found")
        
        # Prepare the command to run the error analyzer
        cmd = [
            "python3", script_path,
            "--job-name", request.job_name,
            "--job-id", request.job_id,
            "--error-log", request.error_log[:2000],  # Limit log size
            "--output-format", "json"
        ]
        
        if request.command:
            cmd.extend(["--command", request.command])
        if request.schedule:
            cmd.extend(["--schedule", request.schedule])
        
        # Run the error analyzer
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=30  # 30 second timeout
        )
        
        print(f"Error analyzer stdout: {result.stdout}")
        print(f"Error analyzer stderr: {result.stderr}")
        print(f"Error analyzer return code: {result.returncode}")
        
        if result.returncode != 0:
            raise HTTPException(
                status_code=500, 
                detail=f"Error analyzer failed: {result.stderr}"
            )
        
        # Parse the JSON response
        try:
            analysis_result = json.loads(result.stdout)
            print(f"Parsed analysis result: {json.dumps(analysis_result, indent=2)}")
        except json.JSONDecodeError as e:
            print(f"JSON decode error: {e}")
            print(f"Raw stdout: {result.stdout}")
            raise HTTPException(
                status_code=500,
                detail="Failed to parse error analyzer response"
            )
        
        # Transform the response to match our API schema
        response = ErrorAnalysisResponse(
            error_classification=ErrorClassification(
                error_type=analysis_result.get("error_classification", {}).get("error_type", "Unknown"),
                severity=analysis_result.get("error_classification", {}).get("severity", "medium"),
                category=analysis_result.get("error_classification", {}).get("category", "General")
            ),
            root_cause_analysis=RootCauseAnalysis(
                primary_cause=analysis_result.get("root_cause_analysis", {}).get("primary_cause", "Unable to determine"),
                contributing_factors=analysis_result.get("root_cause_analysis", {}).get("contributing_factors", []),
                confidence_score=analysis_result.get("root_cause_analysis", {}).get("confidence_score", 0.5)
            ),
            immediate_fixes=[
                ImmediateFix(
                    priority=fix.get("priority", "medium"),
                    action=fix.get("action", ""),
                    description=fix.get("description", ""),
                    estimated_time=fix.get("estimated_time", "Unknown")
                )
                for fix in analysis_result.get("immediate_fixes", [])
            ],
            prevention_strategies=[
                PreventionStrategy(
                    strategy=strategy.get("strategy", ""),
                    implementation=strategy.get("implementation", ""),
                    long_term_benefit=strategy.get("long_term_benefit", "")
                )
                for strategy in analysis_result.get("prevention_strategies", [])
            ],
            monitoring_recommendations=analysis_result.get("monitoring_recommendations", [])
        )
        
        print(f"Final API response: {response.dict()}")
        return response
        
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=408, detail="Error analysis timed out")
    except Exception as e:
        print(f"Error in analyze_error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")