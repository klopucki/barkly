export interface Booking {
  id: number;
  trainingId: number;
  dogId: number | null;
  ownerName: string;
  email: string;
  dogName: string;
  notes: string;
  createdAt: string;
  status?: 'PENDING' | 'CONFIRMED' | 'DECLINED';
}

export interface MyTrainingBooking {
  bookingId: number;
  trainingId: number;
  dogId: number | null;
  dogName: string;
  trainingTitle: string;
  trainerName: string;
  trainingType: string;
  startAt: string;
  status?: 'PENDING' | 'CONFIRMED' | 'DECLINED';
}
