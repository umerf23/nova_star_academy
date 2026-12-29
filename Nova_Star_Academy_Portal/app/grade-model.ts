export const GRADES = ["Class 9", "Class 10", "First Year", "Second Year"] as const;
export const SUBJECTS = ["Physics","Chemistry","Mathematics","Computer Science","Biology","English","Urdu","Islamiat","Tarjuma-tul-Quran","Pakistan Studies"] as const;
export const TESTS = Array.from({length:10},(_,i)=>"Test "+(i+1));
export type Grade = typeof GRADES[number];
export function gradeOf(v:unknown):Grade|undefined {
 const k=String(v??"").trim().toLowerCase().replace(/[\s-]+/g,"");
 if(["9","9th","class9","class9th","grade9","ix"].includes(k))return "Class 9";
 if(["10","10th","class10","class10th","grade10","x"].includes(k))return "Class 10";
 if(["11","11th","class11","grade11","firstyear","1styear","xi"].includes(k))return "First Year";
 if(["12","12th","class12","grade12","secondyear","2ndyear","xii"].includes(k))return "Second Year";
}
