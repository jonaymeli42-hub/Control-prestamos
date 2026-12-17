const test=require('node:test'),assert=require('node:assert/strict');
require('../financing-model.js');
const F=globalThis.ReceivedFinancing;
const base={repaymentMode:'monthly-bullet',card:'Amigo de prueba',receivedAmount:5000000,receivedDate:'2026-10-09',firstDueDate:'2026-11-09',monthCount:6,interestValue:10,paid:0};
test('5 millones al 10%: seis intereses, capital solo en el último mes',()=>{
 assert.equal(F.valid(base),true);assert.deepEqual(F.totals(base),{interest:3000000,total:8000000,monthlyInterest:500000});
 const r=F.schedule(base);assert.equal(r.length,6);assert.deepEqual(r.map(x=>x.amount),[500000,500000,500000,500000,500000,5500000]);assert.equal(r[5].date,'2027-04-09');
});
test('pagos parciales, anticipados y cancelación exacta conservan saldo',()=>{
 const rows=F.schedule({...base,paid:750000});assert.equal(rows[0].remaining,0);assert.equal(rows[1].remaining,250000);assert.equal(rows.reduce((s,r)=>s+r.remaining,0),7250000);
 assert.equal(F.schedule({...base,paid:8000000}).every(r=>r.remaining===0),true);
});
test('día 31 respeta fin de febrero y vuelve al 31, incluye año bisiesto',()=>{
 assert.deepEqual(F.schedule({...base,firstDueDate:'2028-01-31',monthCount:3}).map(r=>r.date),['2028-01-31','2028-02-29','2028-03-31']);
});
test('un mes devuelve capital más un interés; tasa cero solo capital final',()=>{
 assert.equal(F.schedule({...base,monthCount:1})[0].amount,5500000);
 assert.deepEqual(F.schedule({...base,interestValue:0,monthCount:2}).map(r=>r.amount),[0,5000000]);
});
test('centavos se redondean por vencimiento y no se pierden con pagos',()=>{
 const f={...base,receivedAmount:101,interestValue:1.5,monthCount:3,paid:1.52};
 assert.equal(F.totals(f).total,105.56);assert.equal(F.schedule(f).reduce((n,r)=>Math.round((n+r.remaining)*100)/100,0),104.04);
});
test('rechaza fechas inexistentes, antes de recepción, tasas negativas y plazos inválidos',()=>{
 for(const changes of [{firstDueDate:'2027-02-30'},{firstDueDate:'2026-09-09'},{interestValue:-1},{monthCount:0},{monthCount:241},{monthCount:1.5},{receivedAmount:0},{card:''},{interestValue:Infinity}])assert.equal(F.valid({...base,...changes}),false);
 assert.deepEqual(F.schedule({repaymentMode:'single'}),[]);
});

test('primer vencimiento: mes siguiente con fin de mes y cambio de año',()=>{
 assert.equal(F.nextMonthDate('2026-10-09'),'2026-11-09');
 assert.equal(F.nextMonthDate('2027-01-31'),'2027-02-28');
 assert.equal(F.nextMonthDate('2028-01-31'),'2028-02-29');
 assert.equal(F.nextMonthDate('2026-12-15'),'2027-01-15');
 assert.equal(F.nextMonthDate('2026-02-30'),'');
});

test('cuotas normales recibidas: un mes con o sin interés y reparto exacto del capital',()=>{
 const f={...base,repaymentMode:'installments',receivedAmount:100000,monthCount:1};
 assert.equal(F.schedule(f)[0].amount,110000);
 assert.equal(F.schedule({...f,interestValue:0})[0].amount,100000);
 const rows=F.schedule({...f,receivedAmount:100,monthCount:3,interestValue:0});
 assert.deepEqual(rows.map(r=>r.amount),[33.34,33.33,33.33]);
 assert.equal(rows.reduce((s,r)=>s+Math.round(r.capital*100),0),10000);
 const paid=F.schedule({...f,receivedAmount:100,monthCount:3,interestValue:0,paid:40});
 assert.equal(paid[0].remaining,0);assert.equal(paid[1].remaining,26.67);
 assert.equal(F.totals({...f,monthCount:3}).total,130000);
});

test('cuotas recibidas con importes definidos: 12 importes propios y el interés sale de la diferencia',()=>{
 const custom={repaymentMode:'custom-installments',card:'Prestamista de prueba',receivedAmount:120000,receivedDate:'2026-12-17',customInstallments:Array.from({length:12},(_,index)=>({amount:index===11?23000:10000,date:`2027-${String(index+1).padStart(2,'0')}-17`})),paid:0};
 assert.equal(F.isCustomInstallments(custom),true);assert.equal(F.isMonthly(custom),true);assert.equal(F.isInstallments(custom),false);assert.equal(F.valid(custom),true);
 const result=F.totals(custom),rows=F.schedule(custom);
 assert.deepEqual(result,{interest:13000,total:133000,monthlyInterest:0});assert.equal(rows.length,12);assert.deepEqual(rows.map(row=>row.amount),custom.customInstallments.map(row=>row.amount));assert.equal(rows[11].date,'2027-12-17');
 const paid=F.schedule({...custom,paid:10500});assert.equal(paid[0].remaining,0);assert.equal(paid[1].paid,500);assert.equal(paid[1].remaining,9500);
});

test('las cuotas recibidas definidas requieren fechas ordenadas y no pueden sumar menos que el capital',()=>{
 const custom={repaymentMode:'custom-installments',card:'Prestamista de prueba',receivedAmount:1000,receivedDate:'2026-12-17',customInstallments:[{amount:500,date:'2027-01-17'},{amount:500,date:'2027-02-17'}],paid:0};
 assert.equal(F.valid(custom),true);assert.equal(F.valid({...custom,customInstallments:[{amount:400,date:'2027-01-17'},{amount:500,date:'2027-02-17'}]}),false);
 assert.equal(F.valid({...custom,customInstallments:[{amount:500,date:'2027-02-17'},{amount:500,date:'2027-01-17'}]}),false);
 assert.equal(F.valid({...custom,customInstallments:[{amount:500,date:'2027-01-17'},{amount:500,date:'2027-01-17'}]}),false);
});
