import io
from dataclasses import dataclass, field

import pandas as pd

REQUIRED_CORE_COLUMNS = (
    "encounter_id",
    "patient_nbr",
    "discharge_disposition_id",
    "readmitted",
)

RECOMMENDED_UCI_COLUMNS = (
    "race",
    "gender",
    "age",
    "admission_type_id",
    "time_in_hospital",
    "num_lab_procedures",
    "num_procedures",
    "num_medications",
    "number_outpatient",
    "number_emergency",
    "number_inpatient",
    "number_diagnoses",
    "max_glu_serum",
    "A1Cresult",
    "insulin",
    "change",
    "diabetesMed",
)

VALID_READMITTED_VALUES = {"<30", ">30", "NO"}


@dataclass
class ValidationResult:
    is_valid: bool
    row_count: int
    column_count: int
    columns: list[str]
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    missing_summary: dict[str, int] = field(default_factory=dict)
    duplicate_rows: int = 0
    duplicate_encounter_ids: int = 0
    unexpected_columns: list[str] = field(default_factory=list)
    invalid_target_rows: int = 0

    def to_dict(self) -> dict:
        return {
            "is_valid": self.is_valid,
            "row_count": self.row_count,
            "column_count": self.column_count,
            "columns": self.columns,
            "errors": self.errors,
            "warnings": self.warnings,
            "missing_summary": self.missing_summary,
            "duplicate_rows": self.duplicate_rows,
            "duplicate_encounter_ids": self.duplicate_encounter_ids,
            "unexpected_columns": self.unexpected_columns,
            "invalid_target_rows": self.invalid_target_rows,
        }


def parse_csv_bytes(raw_bytes: bytes) -> pd.DataFrame:
    if not raw_bytes or not raw_bytes.strip():
        raise ValueError("Uploaded CSV file is empty.")

    last_error: Exception | None = None
    for encoding in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            df = pd.read_csv(
                io.BytesIO(raw_bytes),
                encoding=encoding,
                na_values=["?", "NA", "N/A", "null", "NULL", ""],
                keep_default_na=True,
                low_memory=False,
            )
            if df.empty or len(df.columns) == 0:
                raise ValueError("CSV contains no data rows.")
            return df
        except ValueError:
            raise
        except Exception as exc:
            last_error = exc
            continue

    raise ValueError(f"Malformed CSV or unsupported encoding: {last_error}")


def validate_diabetes_dataframe(df: pd.DataFrame) -> ValidationResult:
    errors: list[str] = []
    warnings: list[str] = []
    columns = [str(c).strip() for c in df.columns]
    df_cols_set = set(columns)

    missing_required = [col for col in REQUIRED_CORE_COLUMNS if col not in df_cols_set]
    if missing_required:
        errors.append(
            f"Missing required columns: {', '.join(missing_required)}"
        )

    known_cols = set(REQUIRED_CORE_COLUMNS) | set(RECOMMENDED_UCI_COLUMNS)
    unexpected_columns = [c for c in columns if c not in known_cols]
    if unexpected_columns:
        warnings.append(
            f"Additional/unexpected columns detected (preserved for review): {', '.join(unexpected_columns[:15])}"
        )

    non_identifier_cols = [
        c for c in columns if c not in ("encounter_id", "patient_nbr", "readmitted")
    ]
    if len(non_identifier_cols) < 2:
        errors.append("Dataset must include at least 2 clinical feature columns.")

    missing_summary = {
        str(col): int(df[col].isna().sum())
        for col in df.columns
        if int(df[col].isna().sum()) > 0
    }
    if missing_summary:
        warnings.append(
            f"Missing values detected across {len(missing_summary)} column(s)."
        )

    duplicate_rows = int(df.duplicated().sum())
    if duplicate_rows > 0:
        warnings.append(f"Found {duplicate_rows} exact duplicate row(s).")

    duplicate_encounter_ids = 0
    if "encounter_id" in df.columns:
        null_enc = int(df["encounter_id"].isna().sum())
        if null_enc > 0:
            errors.append(f"encounter_id contains {null_enc} missing value(s).")
        duplicate_encounter_ids = int(df["encounter_id"].dropna().duplicated().sum())
        if duplicate_encounter_ids > 0:
            warnings.append(
                f"encounter_id contains {duplicate_encounter_ids} duplicate ID(s)."
            )

    if "patient_nbr" in df.columns:
        null_pat = int(df["patient_nbr"].isna().sum())
        if null_pat > 0:
            errors.append(f"patient_nbr contains {null_pat} missing value(s).")

    invalid_target_rows = 0
    if "readmitted" in df.columns:
        cleaned_target = df["readmitted"].dropna().astype(str).str.strip()
        invalid_mask = ~cleaned_target.isin(VALID_READMITTED_VALUES)
        invalid_target_rows = int(invalid_mask.sum()) + int(df["readmitted"].isna().sum())
        if invalid_target_rows > 0:
            unexpected_cats = sorted(cleaned_target[invalid_mask].unique().tolist())[:5]
            errors.append(
                f"Target column 'readmitted' has {invalid_target_rows} invalid/missing row(s). "
                f"Expected one of {sorted(VALID_READMITTED_VALUES)}; found unexpected: {unexpected_cats}"
            )

    if "discharge_disposition_id" in df.columns:
        coerced = pd.to_numeric(df["discharge_disposition_id"], errors="coerce")
        invalid_disp = int(coerced.isna().sum())
        if invalid_disp > 0:
            warnings.append(
                f"discharge_disposition_id has {invalid_disp} non-numeric or missing value(s)."
            )

    return ValidationResult(
        is_valid=len(errors) == 0,
        row_count=int(len(df)),
        column_count=int(len(columns)),
        columns=columns,
        errors=errors,
        warnings=warnings,
        missing_summary=missing_summary,
        duplicate_rows=duplicate_rows,
        duplicate_encounter_ids=duplicate_encounter_ids,
        unexpected_columns=unexpected_columns,
        invalid_target_rows=invalid_target_rows,
    )
