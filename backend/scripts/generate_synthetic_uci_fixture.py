"""
Generates a CLEARLY LABELLED SYNTHETIC development CSV fixture matching the UCI Diabetes 130-US
Hospitals column structure for local testing when the original UCI dataset is not supplied.
"""
from pathlib import Path
import numpy as np
import pandas as pd


def generate_synthetic_uci_dataframe(
    n_patients: int = 300,
    seed: int = 42,
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    enc_id = 100000
    for p_idx in range(n_patients):
        patient_nbr = 500000 + p_idx
        n_visits = int(rng.choice([1, 1, 1, 2, 3]))
        age_bucket = str(rng.choice(["[40-50)", "[50-60)", "[60-70)", "[70-80)", "[80-90)"]))
        gender = str(rng.choice(["Female", "Male"]))
        race = str(rng.choice(["Caucasian", "AfricanAmerican", "Asian", "Hispanic", "?"], p=[0.6, 0.2, 0.08, 0.07, 0.05]))
        for v in range(n_visits):
            enc_id += 1
            # Include ~5% deceased/hospice dispositions (11, 13, 14, 19, 20, 21) to test Step 3 filtering
            disp = int(rng.choice([1, 1, 1, 3, 6, 11, 13], p=[0.6, 0.1, 0.1, 0.08, 0.07, 0.03, 0.02]))
            inpatient = int(rng.integers(0, 5))
            emergency = int(rng.integers(0, 4))
            stay = int(rng.integers(1, 12))
            a1c = str(rng.choice(["None", "Norm", ">7", ">8"], p=[0.55, 0.15, 0.15, 0.15]))
            risk_logit = -2.2 + 0.35 * inpatient + 0.25 * emergency + (0.6 if a1c == ">8" else 0.0)
            prob = 1.0 / (1.0 + np.exp(-risk_logit))
            readmit = "<30" if rng.random() < prob else str(rng.choice([">30", "NO"]))
            rows.append(
                {
                    "encounter_id": enc_id,
                    "patient_nbr": patient_nbr,
                    "race": race,
                    "gender": gender,
                    "age": age_bucket,
                    "weight": "?",
                    "admission_type_id": int(rng.choice([1, 2, 3])),
                    "discharge_disposition_id": disp,
                    "time_in_hospital": stay,
                    "num_lab_procedures": int(rng.integers(10, 85)),
                    "num_procedures": int(rng.integers(0, 5)),
                    "num_medications": int(rng.integers(3, 30)),
                    "number_outpatient": int(rng.integers(0, 4)),
                    "number_emergency": emergency,
                    "number_inpatient": inpatient,
                    "number_diagnoses": int(rng.integers(3, 10)),
                    "max_glu_serum": str(rng.choice(["None", "Norm", ">200", ">300"])),
                    "A1Cresult": a1c,
                    "insulin": str(rng.choice(["No", "Steady", "Up", "Down"])),
                    "change": str(rng.choice(["No", "Ch"])),
                    "diabetesMed": str(rng.choice(["Yes", "No"])),
                    "readmitted": readmit,
                }
            )
    return pd.DataFrame(rows)


if __name__ == "__main__":
    out_path = Path(__file__).resolve().parents[2] / "data" / "raw" / "synthetic_uci_dev_fixture.csv"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_uci_dataframe(n_patients=400, seed=42)
    df.to_csv(out_path, index=False)
    print(f"Generated SYNTHETIC development fixture ({len(df)} rows) at {out_path}")
