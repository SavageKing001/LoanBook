import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

export type RootStackParamList = {
  Onboarding: undefined;
  Login: { initialMode?: 'login' | 'signup' };
  ResetPassword: undefined;
  App: undefined;
};

export type TabsParamList = {
  HomeTab: undefined;
  BorrowersTab: undefined;
  AddLoanTab: undefined;
  ReportsTab: undefined;
  SettingsTab: undefined;
};

export type AppStackParamList = {
  Tabs: undefined;
  AddLoan: undefined;
  LoanDetail: { loan: any };
  EditLoan: { loan: any };
  PaymentHistory: { loanId: string; borrowerName: string };
  PaymentSchedule: { loanId: string; borrowerName: string; currency?: string };
  BorrowerDetail: { borrowerId: string };
};

export type RootStackNav<T extends keyof RootStackParamList> = StackNavigationProp<RootStackParamList, T>;
export type RootStackRoute<T extends keyof RootStackParamList> = RouteProp<RootStackParamList, T>;

export type AppStackNav<T extends keyof AppStackParamList> = StackNavigationProp<AppStackParamList, T>;
export type AppStackRoute<T extends keyof AppStackParamList> = RouteProp<AppStackParamList, T>;

