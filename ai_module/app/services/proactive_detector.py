"""
Real-time Proactive Failure Detection System
Analyzes job patterns and predicts failures before they happen
"""
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from typing import Dict, List, Tuple, Optional
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler
from app.core.database import get_db
from app.services.predictor import _load, _build_features, predict, MODEL_PATH, SCALER_PATH

class ProactiveDetector:
    def __init__(self):
        self.anomaly_detector = None
        self.scaler = None
        self.risk_thresholds = {
            'HIGH': 0.7,
            'MEDIUM': 0.4,
            'LOW': 0.0
        }
        
    async def initialize(self):
        """Initialize anomaly detection models"""
        # Load existing models or train new ones
        db = get_db()
        docs = await db["JobMetric"].find({}).to_list(length=10000)
        
        if len(docs) > 100:
            df = _build_features(docs)
            features = df.select_dtypes(include=[np.number]).fillna(0)
            
            # Train anomaly detector
            self.anomaly_detector = IsolationForest(
                contamination=0.1,  # Expect 10% anomalies
                random_state=42,
                n_estimators=100
            )
            self.scaler = StandardScaler()
            
            X_scaled = self.scaler.fit_transform(features)
            self.anomaly_detector.fit(X_scaled)
            
    async def analyze_job_health(self, job_name: str, org_id: str = None) -> Dict:
        """Comprehensive health analysis for a specific job"""
        db = get_db()
        
        # Get recent job history (last 30 days)
        cutoff = datetime.utcnow() - timedelta(days=30)
        query = {"job_name": job_name, "timestamp": {"$gte": cutoff.isoformat()}}
        if org_id:
            query["org_id"] = org_id
            
        docs = await db["JobMetric"].find(query).sort("timestamp", -1).to_list(length=1000)
        
        if len(docs) < 5:
            return {"status": "insufficient_data", "risk_level": "UNKNOWN"}
            
        df = pd.DataFrame(docs)
        
        # Calculate health metrics
        health_metrics = await self._calculate_health_metrics(df)
        
        # Detect anomalies
        anomalies = await self._detect_anomalies(df)
        
        # Predict next failure probability
        failure_prediction = await self._predict_next_failure(df)
        
        # Generate risk assessment
        risk_assessment = self._assess_risk(health_metrics, anomalies, failure_prediction)
        
        # Generate actionable recommendations
        recommendations = self._generate_recommendations(risk_assessment, health_metrics)
        
        return {
            "job_name": job_name,
            "org_id": org_id,
            "analysis_timestamp": datetime.utcnow().isoformat(),
            "health_metrics": health_metrics,
            "anomalies": anomalies,
            "failure_prediction": failure_prediction,
            "risk_assessment": risk_assessment,
            "recommendations": recommendations,
            "next_check_in": (datetime.utcnow() + timedelta(hours=6)).isoformat()
        }
        
    async def _calculate_health_metrics(self, df: pd.DataFrame) -> Dict:
        """Calculate comprehensive health metrics"""
        recent_7d = df[df['timestamp'] >= (datetime.utcnow() - timedelta(days=7)).isoformat()]
        recent_24h = df[df['timestamp'] >= (datetime.utcnow() - timedelta(hours=24)).isoformat()]
        
        return {
            "total_runs": len(df),
            "failure_rate_30d": (df['status'] == 'failure').mean(),
            "failure_rate_7d": (recent_7d['status'] == 'failure').mean() if len(recent_7d) > 0 else 0,
            "failure_rate_24h": (recent_24h['status'] == 'failure').mean() if len(recent_24h) > 0 else 0,
            
            "avg_execution_time": df['execution_time'].mean(),
            "execution_time_trend": self._calculate_trend(df, 'execution_time'),
            "execution_time_volatility": df['execution_time'].std(),
            
            "avg_cpu_usage": df['cpu_usage'].mean(),
            "cpu_trend": self._calculate_trend(df, 'cpu_usage'),
            "max_cpu_24h": recent_24h['cpu_usage'].max() if len(recent_24h) > 0 else 0,
            
            "avg_memory_usage": df['memory_usage'].mean(),
            "memory_trend": self._calculate_trend(df, 'memory_usage'),
            "max_memory_24h": recent_24h['memory_usage'].max() if len(recent_24h) > 0 else 0,
            
            "consecutive_failures": self._count_consecutive_failures(df),
            "days_since_last_failure": self._days_since_last_failure(df),
            "retry_frequency": df['retry_count'].mean(),
            
            "resource_pressure_score": self._calculate_resource_pressure(df),
            "stability_score": self._calculate_stability_score(df)
        }
        
    def _calculate_trend(self, df: pd.DataFrame, column: str) -> float:
        """Calculate trend direction (-1 to 1, negative = decreasing, positive = increasing)"""
        if len(df) < 3:
            return 0.0
            
        # Simple linear trend calculation
        x = np.arange(len(df))
        y = df[column].values
        
        # Remove NaN values
        mask = ~np.isnan(y)
        if mask.sum() < 3:
            return 0.0
            
        x, y = x[mask], y[mask]
        
        # Calculate correlation coefficient as trend indicator
        if len(x) > 1 and np.std(y) > 0:
            correlation = np.corrcoef(x, y)[0, 1]
            return correlation if not np.isnan(correlation) else 0.0
        return 0.0
        
    def _count_consecutive_failures(self, df: pd.DataFrame) -> int:
        """Count consecutive failures from most recent"""
        consecutive = 0
        for _, row in df.iterrows():
            if row['status'] == 'failure':
                consecutive += 1
            else:
                break
        return consecutive
        
    def _days_since_last_failure(self, df: pd.DataFrame) -> float:
        """Days since last failure"""
        failures = df[df['status'] == 'failure']
        if len(failures) == 0:
            return 30.0  # No failures in 30 days
            
        last_failure = pd.to_datetime(failures.iloc[0]['timestamp'])
        return (datetime.utcnow() - last_failure.replace(tzinfo=None)).total_seconds() / 86400
        
    def _calculate_resource_pressure(self, df: pd.DataFrame) -> float:
        """Calculate resource pressure score (0-1)"""
        cpu_pressure = (df['cpu_usage'] > 80).mean()
        memory_pressure = (df['memory_usage'] > 80).mean()
        disk_pressure = (df.get('disk_usage', pd.Series([0])) > 80).mean()
        
        return (cpu_pressure + memory_pressure + disk_pressure) / 3
        
    def _calculate_stability_score(self, df: pd.DataFrame) -> float:
        """Calculate stability score (0-1, higher = more stable)"""
        # Factors that indicate stability
        low_failure_rate = 1 - min(1.0, (df['status'] == 'failure').mean() * 4)  # Cap at 25% failure rate
        low_retry_rate = 1 - min(1.0, df['retry_count'].mean() / 5)  # Cap at 5 retries
        consistent_timing = 1 - min(1.0, df['execution_time'].std() / df['execution_time'].mean()) if df['execution_time'].mean() > 0 else 0
        
        return (low_failure_rate + low_retry_rate + consistent_timing) / 3
        
    async def _detect_anomalies(self, df: pd.DataFrame) -> Dict:
        """Detect anomalies in recent job executions"""
        if self.anomaly_detector is None or len(df) < 5:
            return {"anomaly_count": 0, "anomaly_score": 0.0, "recent_anomalies": []}
            
        # Prepare features for anomaly detection
        numeric_cols = df.select_dtypes(include=[np.number]).columns
        features = df[numeric_cols].fillna(0)
        
        if len(features.columns) == 0:
            return {"anomaly_count": 0, "anomaly_score": 0.0, "recent_anomalies": []}
            
        try:
            X_scaled = self.scaler.transform(features)
            anomaly_scores = self.anomaly_detector.decision_function(X_scaled)
            is_anomaly = self.anomaly_detector.predict(X_scaled) == -1
            
            # Get recent anomalies (last 7 days)
            recent_mask = pd.to_datetime(df['timestamp']) >= (datetime.utcnow() - timedelta(days=7))
            recent_anomalies = []
            
            for i, (idx, row) in enumerate(df.iterrows()):
                if recent_mask.iloc[i] and is_anomaly[i]:
                    recent_anomalies.append({
                        "timestamp": row['timestamp'],
                        "anomaly_score": float(anomaly_scores[i]),
                        "execution_time": row.get('execution_time', 0),
                        "cpu_usage": row.get('cpu_usage', 0),
                        "memory_usage": row.get('memory_usage', 0),
                        "status": row.get('status', 'unknown')
                    })
                    
            return {
                "anomaly_count": int(is_anomaly.sum()),
                "anomaly_score": float(np.mean(anomaly_scores)),
                "recent_anomalies": recent_anomalies[:5]  # Last 5 anomalies
            }
            
        except Exception as e:
            return {"anomaly_count": 0, "anomaly_score": 0.0, "recent_anomalies": [], "error": str(e)}
            
    async def _predict_next_failure(self, df: pd.DataFrame) -> Dict:
        """Predict probability of next execution failing"""
        if len(df) == 0:
            return {"probability": 0.0, "confidence": "low", "risk_factors": []}
            
        # Use the latest job metrics for prediction
        latest = df.iloc[0].to_dict()
        
        try:
            # Use existing prediction model
            prediction = predict(latest)
            
            # Calculate time-based risk factors
            time_factors = self._analyze_temporal_patterns(df)
            
            return {
                "probability": prediction["failure_probability"],
                "confidence": prediction["confidence"],
                "risk_level": prediction["risk_level"],
                "risk_factors": prediction["risk_factors"],
                "temporal_factors": time_factors,
                "recommendation": prediction["recommendation"]
            }
            
        except Exception as e:
            return {
                "probability": 0.0,
                "confidence": "low",
                "risk_factors": [f"Prediction error: {str(e)}"],
                "temporal_factors": {}
            }
            
    def _analyze_temporal_patterns(self, df: pd.DataFrame) -> Dict:
        """Analyze temporal failure patterns"""
        df['hour'] = pd.to_datetime(df['timestamp']).dt.hour
        df['day_of_week'] = pd.to_datetime(df['timestamp']).dt.dayofweek
        
        # Find high-risk time periods
        hourly_failures = df.groupby('hour')['status'].apply(lambda x: (x == 'failure').mean())
        daily_failures = df.groupby('day_of_week')['status'].apply(lambda x: (x == 'failure').mean())
        
        current_hour = datetime.utcnow().hour
        current_day = datetime.utcnow().weekday()
        
        return {
            "current_hour_risk": float(hourly_failures.get(current_hour, 0)),
            "current_day_risk": float(daily_failures.get(current_day, 0)),
            "high_risk_hours": hourly_failures.nlargest(3).to_dict(),
            "high_risk_days": daily_failures.nlargest(3).to_dict()
        }
        
    def _assess_risk(self, health_metrics: Dict, anomalies: Dict, failure_prediction: Dict) -> Dict:
        """Comprehensive risk assessment"""
        risk_factors = []
        risk_score = 0.0
        
        # Health-based risk factors
        if health_metrics["failure_rate_24h"] > 0.3:
            risk_factors.append("High failure rate in last 24 hours")
            risk_score += 0.3
            
        if health_metrics["consecutive_failures"] > 2:
            risk_factors.append(f"Multiple consecutive failures ({health_metrics['consecutive_failures']})")
            risk_score += 0.2
            
        if health_metrics["resource_pressure_score"] > 0.7:
            risk_factors.append("High resource pressure")
            risk_score += 0.2
            
        if health_metrics["stability_score"] < 0.3:
            risk_factors.append("Low stability score")
            risk_score += 0.15
            
        # Anomaly-based risk factors
        if anomalies["anomaly_count"] > 3:
            risk_factors.append(f"Multiple anomalies detected ({anomalies['anomaly_count']})")
            risk_score += 0.15
            
        # Prediction-based risk factors
        if failure_prediction["probability"] > 0.7:
            risk_factors.append("High failure probability predicted")
            risk_score += 0.3
            
        # Determine risk level
        if risk_score >= self.risk_thresholds['HIGH']:
            risk_level = "HIGH"
        elif risk_score >= self.risk_thresholds['MEDIUM']:
            risk_level = "MEDIUM"
        else:
            risk_level = "LOW"
            
        return {
            "risk_level": risk_level,
            "risk_score": min(1.0, risk_score),
            "risk_factors": risk_factors,
            "early_warning_cycles": max(1, int(3 - risk_score * 3)),  # 1-3 cycles warning
            "intervention_required": risk_level in ["HIGH", "MEDIUM"]
        }
        
    def _generate_recommendations(self, risk_assessment: Dict, health_metrics: Dict) -> List[Dict]:
        """Generate actionable recommendations"""
        recommendations = []
        
        if risk_assessment["risk_level"] == "HIGH":
            recommendations.extend([
                {
                    "priority": "CRITICAL",
                    "action": "Immediate Investigation Required",
                    "description": "Job showing high failure risk - investigate immediately",
                    "timeline": "Within 1 hour"
                },
                {
                    "priority": "HIGH",
                    "action": "Scale Resources",
                    "description": "Consider increasing CPU/memory allocation",
                    "timeline": "Before next execution"
                }
            ])
            
        if health_metrics["resource_pressure_score"] > 0.6:
            recommendations.append({
                "priority": "MEDIUM",
                "action": "Resource Optimization",
                "description": "Optimize resource usage or increase limits",
                "timeline": "Within 24 hours"
            })
            
        if health_metrics["consecutive_failures"] > 1:
            recommendations.append({
                "priority": "HIGH",
                "action": "Debug Failure Pattern",
                "description": "Investigate root cause of consecutive failures",
                "timeline": "Within 4 hours"
            })
            
        if health_metrics["execution_time_trend"] > 0.5:
            recommendations.append({
                "priority": "MEDIUM",
                "action": "Performance Review",
                "description": "Execution time increasing - review for performance issues",
                "timeline": "Within 48 hours"
            })
            
        if not recommendations:
            recommendations.append({
                "priority": "LOW",
                "action": "Continue Monitoring",
                "description": "Job appears healthy - maintain current monitoring",
                "timeline": "Next scheduled check"
            })
            
        return recommendations

# Global detector instance
proactive_detector = ProactiveDetector()