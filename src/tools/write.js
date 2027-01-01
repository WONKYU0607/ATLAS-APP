// 6번에서만 쓰는 로그인한 Firebase 읽기·쓰기 (앱과 같은 로그인 상태를 같이 씀)
import { db, onAuth, addExcludedAttraction } from '../firebase'
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

const ref = (path) => doc(db, ...path.split('/'))
export const io = {
  onLogin: onAuth,
  exclude: addExcludedAttraction,                       // 앱의 영구 제외 버튼과 같은 함수
  get: async (path) => { const s = await getDoc(ref(path)); return s.exists() ? s.data() : null },
  update: (path, fields) => updateDoc(ref(path), fields),
  create: (path, fields) => setDoc(ref(path), fields, { merge: true }),   // 문서가 없을 때 새로 만듦
}
