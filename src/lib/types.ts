export type UserRole = "STUDENT" | "LIBRARIAN";

export interface User {
  id: string;
  student_code: string;
  full_name: string;
  email: string;
  major: string;
  role: UserRole;
  avatar_color: string;
}

export interface Shelf {
  id: string;
  floor: number;
  zone_name: string;
  shelf_code: string;
  campus: string;
  x: number;
  y: number;
  width: number;
  height: number;
  category_hint: string;
}

export type CopyType = "CIRCULATING" | "REFERENCE_ONLY";
export type CopyStatus = "AVAILABLE" | "RESERVED" | "BORROWED" | "MAINTENANCE";

export interface BookCopy {
  id: string;
  book_id: string;
  barcode: string;
  campus: string;
  shelf_id: string;
  shelf_code?: string;
  floor?: number;
  zone_name?: string;
  copy_type: CopyType;
  condition: string;
  status: CopyStatus;
  due_date: string | null;
}

export interface Book {
  id: string;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  publish_year: number;
  language: string;
  pages: number;
  category: string;
  course_codes: string;
  cover_url?: string | null;
  cover_gradient: string;
  cover_emoji: string;
  rating: number;
  borrow_count: number;
  difficulty: string;
  summary: string;
  table_of_contents: string[];
  keywords: string;
  // Computed availability fields
  total_copies: number;
  available_copies: number;
  circulating_available: number;
  reference_available: number;
  reserved_copies: number;
  borrowed_copies: number;
  nearest_due_date: string | null;
  primary_shelf_id: string | null;
  primary_shelf_label: string | null;
  copies?: BookCopy[];
}

export type ReservationStatus =
  | "PENDING_PICKUP"
  | "FULFILLED"
  | "CANCELLED"
  | "EXPIRED";

export interface Reservation {
  id: string;
  reservation_code: string;
  user_id: string;
  user_name?: string;
  student_code?: string;
  book_id: string;
  book_title?: string;
  book_author?: string;
  cover_url?: string | null;
  cover_gradient?: string;
  cover_emoji?: string;
  copy_id: string;
  barcode?: string;
  qr_token: string;
  pickup_campus: string;
  shelf_id: string;
  shelf_label?: string;
  reserved_at: string;
  expires_at: string;
  status: ReservationStatus;
  note: string | null;
}

export interface BorrowRecord {
  id: string;
  user_id: string;
  user_name?: string;
  student_code?: string;
  book_id: string;
  book_title?: string;
  book_author?: string;
  cover_url?: string | null;
  cover_gradient?: string;
  cover_emoji?: string;
  copy_id: string;
  barcode?: string;
  borrowed_at: string;
  due_date: string;
  returned_at: string | null;
  renewal_count: number;
  status: "BORROWED" | "RETURNED" | "OVERDUE";
}

export interface WaitlistEntry {
  id: string;
  user_id: string;
  book_id: string;
  book_title?: string;
  book_author?: string;
  nearest_due_date?: string | null;
  position?: number;
  created_at: string;
  status: "WAITING" | "NOTIFIED" | "CANCELLED";
}

export interface SyllabusRecommendation {
  topic: string;
  matchedBooks: Book[];
  status: "AVAILABLE" | "WAITLIST_ONLY" | "MISSING";
  aiNote: string;
}

export interface ExternalBookCandidate {
  externalId: string;
  source: "Open Library" | "Google Books";
  title: string;
  author: string;
  isbn: string;
  publish_year: number;
  pages: number;
  cover_url: string | null;
  summary: string;
  suggestedCategory: string;
}

export interface PersonalReadingStats {
  totalLoans: number;
  activeLoans: number;
  returnedLoans: number;
  totalReservations: number;
  activeReservations: number;
  savedCount: number;
  estimatedPagesRead: number;
  onTimeRate: number;
  searchCount: number;
  categoryBreakdown: { category: string; count: number; percent: number }[];
  monthlyActivity: { month: string; count: number }[];
  favoriteGenre: string;
}
