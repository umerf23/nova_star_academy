export type StudentEntry={name:string;roll:string};
export const normalizeRoll=(value:string)=>value.trim().normalize("NFKC").toLowerCase().replace(/\s+/g," ");
export function parseStudentList(text:string):{students:StudentEntry[];errors:string[]} {
 const students:StudentEntry[]=[],errors:string[]=[];
 const seen=new Set<string>();
 let dataLine=0;
 for(const [i,raw] of text.split(/\r?\n/).entries()){
  const line=raw.trim();if(!line)continue;
  const parts=line.includes("\t")?line.split("\t"):line.includes("|")?line.split("|"):line.split(",");
  const name=(parts[0]||"").trim(),roll=(parts[1]||"").trim();
  if(dataLine++===0&&/^(student( full)? name|full name|name)$/i.test(name)&&/^roll(\s*(no\.?|number|#))?(\s*\/\s*login id)?$/i.test(roll))continue;
  if(parts.length!==2||!name||!roll||name.length>180||roll.length>60){errors.push("Line "+(i+1)+": enter student name and roll number separated by a tab or comma.");continue}
  const k=normalizeRoll(roll);
  if(seen.has(k)){errors.push("Line "+(i+1)+": duplicate roll number "+roll+".");continue}
  seen.add(k);students.push({name,roll});
 }
 if(students.length>50)errors.push("Enter no more than 50 students per batch.");
 return {students,errors};
}
