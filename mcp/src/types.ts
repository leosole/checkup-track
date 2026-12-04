/** Payloads returned by the CheckUpTrack API, mirroring backend/models.py. */

export interface GoogleConfig {
  google_client_id: string | null;
  test_user_enabled: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface AuthResponse {
  access_token: string;
  user: User;
}

export interface Biomarker {
  id: number;
  biomarker_name: string;
  value: number;
  unit: string;
  reference_range: string | null;
  is_abnormal: boolean;
}

export interface Exam {
  id: number;
  title: string;
  date_performed: string;
  pdf_path: string;
  markdown_path: string;
  laboratory: string | null;
  biomarkers: Biomarker[];
  extraction_error: string | null;
  processing: {
    status: string;
    stage: string;
    completed_chunks: number;
    total_chunks: number;
    retry_allowed: boolean;
    updated_at: string;
  } | null;
}

export interface MedicationUse {
  id: number;
  medication_id: number;
  name: string;
  dosage: string;
  frequency_per_day: number;
  start_date: string;
  end_date: string | null;
}

export interface CalendarExam {
  id: number;
  title: string;
  date: string;
}

export interface CalendarMedication {
  id: number;
  medication_id: number;
  name: string;
  dosage: string;
  frequency_per_day: number;
  start_date: string;
  end_date: string | null;
}

export interface CalendarSymptom {
  id: number;
  symptom_id: number;
  title: string;
  observation: string | null;
  start_date: string;
  end_date: string | null;
}

export interface CalendarData {
  exams: CalendarExam[];
  medications: CalendarMedication[];
  symptoms: CalendarSymptom[];
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
  is_abnormal: boolean;
  exam_title: string;
  reference_range: string | null;
}

export interface TimeSeries {
  spec: string;
  unit: string;
  points: TimeSeriesPoint[];
}

export interface TimeSeriesResponse {
  series: TimeSeries[];
}
