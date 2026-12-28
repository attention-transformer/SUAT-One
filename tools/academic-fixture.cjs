'use strict'
const {academicPages}=require('../server/official.cjs')
const semester='2026年秋季学期'
const table=(cols,row)=>'<meta charset=utf-8><table><tr>'+cols.map(k=>'<th>'+k+'</th>').join('')+'</tr><tr>'+row.map(k=>'<td>'+k+'</td>').join('')+'</tr></table>'
const school=new URL(academicPages.courses).origin
const grade='<h2>2025-2026-2</h2>'+table(['学号','课程名称','学分','最终成绩','修读性质'],['PRIVATE-NAME','教务成绩样例甲','2','B+','首次'])+'<h3>2026年秋季学期</h3>'+table(['学号','姓名','学期','课程名称','学分','等级','期中成绩'],['PRIVATE-CODE','PRIVATE-NAME',semester,'安全测试样例',2,'A','83'])
const pending=table(['课程名称','学分','绩点','成绩','学期'],['成绩待公布样例',2,'--','--',semester])
const exam='<h2>2026-2027-1</h2>'+table(['姓名','课程名称','时间地点','状态'],['PRIVATE-NAME','考试测试样例','2026-09-02 09:00~11:00<br>考场：天璇楼 210　座位号（16）','已安排'])
const term='<meta charset=utf-8><select id=allSemesters><option selected value="5">'+semester+'</option><option value="6">2027年春季学期</option></select><script>window.semesters=[{id:5,dateWeekComparisons:[{week:1,weekdayNum:1,date_:"2026-08-24"},{week:2,weekdayNum:1,date_:"2026-09-02"}]}]</script>'
const records={studentTableVms:[{studentName:'PRIVATE-NAME',activities:[{courseName:'实验课测试样例',lessonCode:'LAB-1',startTime:'0830',endTime:'0955',weekday:1,weekIndexes:[1,2],experiment:true,room:'203',building:'天权2',campus:'主校区',teachers:['示例教师'],studentCode:'PRIVATE-CODE'}]}]}
module.exports={semester,table,school,grade:grade+pending,exam,term,records}
