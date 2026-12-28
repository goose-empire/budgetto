// Google sign-in and Firestore, bundled into cloud.js. Loaded only when a Firebase project is set up.
import{initializeApp}from'firebase/app';
import{initializeAuth,connectAuthEmulator,indexedDBLocalPersistence,browserPopupRedirectResolver,GoogleAuthProvider,signInWithPopup,signInWithCredential,signOut}from'firebase/auth';
import{getFirestore,connectFirestoreEmulator,collection,doc,query,where,orderBy,limit,startAfter,getDocs,writeBatch,serverTimestamp,Timestamp}from'firebase/firestore/lite';

export function connect({emulator,...conf}){
  const app=initializeApp(conf),fs=getFirestore(app);
  // Preparing the popup early keeps phones from blocking it.
  const auth=initializeAuth(app,{persistence:indexedDBLocalPersistence,popupRedirectResolver:browserPopupRedirectResolver});
  if(emulator){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(fs,'127.0.0.1',8085)}
  const who=u=>u&&{uid:u.uid,email:u.email||''},docs=()=>collection(fs,'users',auth.currentUser.uid,'docs');
  return{
    async user(){await auth.authStateReady();return who(auth.currentUser)},
    async signIn(){
      if(emulator)return who((await signInWithCredential(auth,GoogleAuthProvider.credential(JSON.stringify(emulator)))).user);
      const g=new GoogleAuthProvider;g.setCustomParameters({prompt:'select_account'});return who((await signInWithPopup(auth,g)).user);
    },
    signOut:()=>signOut(auth),
    // Everything stored after [seconds, nanos], oldest first.
    async pull(from){
      const out=[];let last=null;
      for(;;){
        const s=await getDocs(query(docs(),where('at','>',new Timestamp(...from)),orderBy('at'),...(last?[startAfter(last)]:[]),limit(300)));
        for(const d of s.docs){const{p,v,ts,at}=d.data();out.push({p,v:v===null?null:JSON.parse(v),ts,at:[at.seconds,at.nanoseconds]})}
        if(s.size<300)return out;last=s.docs[s.size-1];
      }
    },
    async push(list){const b=writeBatch(fs);for(const{p,v,ts}of list)b.set(doc(docs(),encodeURIComponent(p)),{p,v:v===null?null:JSON.stringify(v),ts,at:serverTimestamp()});await b.commit()}
  };
}
