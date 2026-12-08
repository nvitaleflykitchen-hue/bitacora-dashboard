// @vitest-environment node
import {it,expect} from 'vitest'
import {privatePlanDate,latestProgress} from './privatePlans'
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
