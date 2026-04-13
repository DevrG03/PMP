declare module "firebase/app" {
  export type FirebaseApp = any;
  export function getApp(): FirebaseApp;
  export function getApps(): FirebaseApp[];
  export function initializeApp(options: any): FirebaseApp;
}

declare module "firebase/auth" {
  export type Auth = any;
  export function getAuth(app: any): Auth;
  export function signInWithEmailAndPassword(auth: Auth, email: string, password: string): Promise<any>;
}