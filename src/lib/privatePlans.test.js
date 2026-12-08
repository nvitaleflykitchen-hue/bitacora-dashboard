// @vitest-environment node
import {it,expect} from 'vitest'
import {privatePlanDate,latestProgress,privatePlanDayStatus,summarizePrivatePlan} from './privatePlans'
it('cuenta día 1 desde ingreso y no desplaza las fechas por zona horaria',()=>{
 expect(privatePlanDate('2026-12-07',1)).toBe('7/12/2026')
 expect(privatePlanDate('2026-12-07',30)).toBe('5/1/2027')
 expect(privatePlanDate('2026-12-07',90)).toBe('6/3/2027')
 expect(privatePlanDate('2026-12-07',150)).toBe('5/5/2027')
 expect(privatePlanDate('2026-12-07',180)).toBe('4/6/2027')
})
it('usa el último informe de cada entregable y no confunde sin avance con validado',()=>{
 const result=latestProgress([{id:'a'},{id:'b'}],[{id:'new',entregable_id:'a',estado:'presentado'},{id:'old',entregable_id:'a',estado:'en_curso'}])
 expect(result[0].latest.id).toBe('new');expect(result[1].latest).toBeNull()
})

it('calcula cuenta regresiva y resumen de avance declarado vs validado por etapa',()=>{
 const day=privatePlanDayStatus('2026-12-07',180,new Date('2026-12-08T12:00:00Z'))
 expect(day.currentDay).toBe(2)
 expect(day.remainingDays).toBe(178)
 expect(day.daysTo90).toBe(88)
 const sum=summarizePrivatePlan(
  [
   {id:'1',etapa:1,titulo:'Mapa',latest:{estado:'validado',progreso:100}},
   {id:'2',etapa:1,titulo:'Capacitación mensual',latest:{estado:'presentado',progreso:50}},
  ],
  [{numero:1,titulo:'Inmersión',desde:1,hasta:30}]
 )
 expect(sum.declaredPct).toBe(75)
 expect(sum.validatedCount).toBe(1)
 expect(sum.validatedPct).toBe(50)
 expect(sum.byStage[0].hasTrainingDone).toBe(true)
})
