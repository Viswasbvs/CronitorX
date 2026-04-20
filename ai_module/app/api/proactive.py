from fastapi import APIRouter, HTTPException, Query
from typing import Optional, List
from app.services.proactive_detector import proactive_detector
from app.core.database import get_db

router = APIRouter(prefix="/proactive", tags=["Proactive Detection"])

@router.post("/initialize")
async def initialize_detector():
    """Initialize the proactive detection system"""
    try:
        await proactive_detector.initialize()
        return {"message": "Proactive detector initialized successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Initialization failed: {str(e)}")

@router.get("/health/{job_name}")
async def analyze_job_health(
    job_name: str,
    org_id: Optional[str] = Query(None, description="Organization ID filter")
):
    """Get comprehensive health analysis for a specific job"""
    try:
        analysis = await proactive_detector.analyze_job_health(job_name, org_id)
        return analysis
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Health analysis failed: {str(e)}")

@router.get("/dashboard")
async def get_proactive_dashboard(
    org_id: Optional[str] = Query(None, description="Organization ID filter"),
    limit: int = Query(10, description="Number of jobs to analyze")
):
    """Get proactive monitoring dashboard for all jobs"""
    try:
        db = get_db()
        
        # Get unique job names
        pipeline = [
            {"$group": {"_id": "$job_name", "last_run": {"$max": "$timestamp"}}},
            {"$sort": {"last_run": -1}},
            {"$limit": limit}
        ]
        
        if org_id:
            pipeline.insert(0, {"$match": {"org_id": org_id}})
            
        job_names = await db["JobMetric"].aggregate(pipeline).to_list(length=limit)
        
        # Analyze each job
        analyses = []
        for job_info in job_names:
            job_name = job_info["_id"]
            try:
                analysis = await proactive_detector.analyze_job_health(job_name, org_id)
                analyses.append(analysis)
            except Exception as e:
                analyses.append({
                    "job_name": job_name,
                    "error": str(e),
                    "risk_assessment": {"risk_level": "UNKNOWN"}
                })
        
        # Sort by risk level
        risk_order = {"HIGH": 3, "MEDIUM": 2, "LOW": 1, "UNKNOWN": 0}
        analyses.sort(key=lambda x: risk_order.get(x.get("risk_assessment", {}).get("risk_level", "UNKNOWN"), 0), reverse=True)
        
        # Summary statistics
        total_jobs = len(analyses)
        high_risk = sum(1 for a in analyses if a.get("risk_assessment", {}).get("risk_level") == "HIGH")
        medium_risk = sum(1 for a in analyses if a.get("risk_assessment", {}).get("risk_level") == "MEDIUM")
        low_risk = sum(1 for a in analyses if a.get("risk_assessment", {}).get("risk_level") == "LOW")
        
        return {
            "summary": {
                "total_jobs": total_jobs,
                "high_risk_jobs": high_risk,
                "medium_risk_jobs": medium_risk,
                "low_risk_jobs": low_risk,
                "critical_alerts": high_risk,
                "requires_attention": high_risk + medium_risk
            },
            "job_analyses": analyses,
            "generated_at": proactive_detector._get_current_timestamp()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Dashboard generation failed: {str(e)}")

@router.get("/alerts")
async def get_active_alerts(
    org_id: Optional[str] = Query(None, description="Organization ID filter"),
    risk_level: Optional[str] = Query(None, description="Filter by risk level (HIGH, MEDIUM, LOW)")
):
    """Get active alerts and recommendations"""
    try:
        db = get_db()
        
        # Get recent job names (last 24 hours)
        from datetime import datetime, timedelta
        cutoff = datetime.utcnow() - timedelta(hours=24)
        
        pipeline = [
            {"$match": {"timestamp": {"$gte": cutoff.isoformat()}}},
            {"$group": {"_id": "$job_name", "last_run": {"$max": "$timestamp"}}},
            {"$sort": {"last_run": -1}}
        ]
        
        if org_id:
            pipeline[0]["$match"]["org_id"] = org_id
            
        job_names = await db["JobMetric"].aggregate(pipeline).to_list(length=50)
        
        alerts = []
        for job_info in job_names:
            job_name = job_info["_id"]
            try:
                analysis = await proactive_detector.analyze_job_health(job_name, org_id)
                
                risk_level_filter = risk_level or "MEDIUM"  # Default to MEDIUM and above
                job_risk = analysis.get("risk_assessment", {}).get("risk_level", "LOW")
                
                # Include HIGH risk always, MEDIUM if requested, LOW only if specifically requested
                should_include = (
                    job_risk == "HIGH" or
                    (job_risk == "MEDIUM" and risk_level_filter in ["MEDIUM", "LOW"]) or
                    (job_risk == "LOW" and risk_level_filter == "LOW")
                )
                
                if should_include and analysis.get("risk_assessment", {}).get("intervention_required", False):
                    alerts.append({
                        "job_name": job_name,
                        "org_id": org_id,
                        "risk_level": job_risk,
                        "risk_score": analysis.get("risk_assessment", {}).get("risk_score", 0),
                        "risk_factors": analysis.get("risk_assessment", {}).get("risk_factors", []),
                        "recommendations": analysis.get("recommendations", []),
                        "failure_probability": analysis.get("failure_prediction", {}).get("probability", 0),
                        "last_analysis": analysis.get("analysis_timestamp"),
                        "next_check": analysis.get("next_check_in")
                    })
                    
            except Exception as e:
                # Include error as alert
                alerts.append({
                    "job_name": job_name,
                    "org_id": org_id,
                    "risk_level": "UNKNOWN",
                    "error": str(e),
                    "recommendations": [{
                        "priority": "HIGH",
                        "action": "Fix Monitoring",
                        "description": f"Unable to analyze job: {str(e)}",
                        "timeline": "Immediate"
                    }]
                })
        
        # Sort by risk score
        alerts.sort(key=lambda x: x.get("risk_score", 0), reverse=True)
        
        return {
            "total_alerts": len(alerts),
            "critical_count": sum(1 for a in alerts if a.get("risk_level") == "HIGH"),
            "warning_count": sum(1 for a in alerts if a.get("risk_level") == "MEDIUM"),
            "alerts": alerts
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Alert generation failed: {str(e)}")

@router.get("/recommendations/{job_name}")
async def get_job_recommendations(
    job_name: str,
    org_id: Optional[str] = Query(None, description="Organization ID filter")
):
    """Get detailed recommendations for a specific job"""
    try:
        analysis = await proactive_detector.analyze_job_health(job_name, org_id)
        
        return {
            "job_name": job_name,
            "risk_assessment": analysis.get("risk_assessment", {}),
            "recommendations": analysis.get("recommendations", []),
            "health_metrics": analysis.get("health_metrics", {}),
            "failure_prediction": analysis.get("failure_prediction", {}),
            "generated_at": analysis.get("analysis_timestamp")
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Recommendation generation failed: {str(e)}")

# Add helper method to proactive_detector
def _get_current_timestamp():
    from datetime import datetime
    return datetime.utcnow().isoformat()

# Monkey patch the method
proactive_detector._get_current_timestamp = _get_current_timestamp