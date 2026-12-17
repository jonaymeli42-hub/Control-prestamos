/* Received financing: monthly interest, regular installments and user-defined installments. */
(() => {
  const round = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const toCents = n => Math.round((Number(n) + Number.EPSILON) * 100);
  const dateParts = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y,m,d] = value.split('-').map(Number), date = new Date(y,m-1,d);
    return date.getFullYear() === y && date.getMonth() === m-1 && date.getDate() === d ? [y,m,d] : null;
  };
  const validDate = value => dateParts(value) !== null;
  function nextMonthDate(value) {
    const parts=dateParts(value);if(!parts)return '';
    const [y,m,d]=parts,target=new Date(y,m,1),day=Math.min(d,new Date(target.getFullYear(),target.getMonth()+1,0).getDate());
    return `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  }
  const isInstallments = f => f?.repaymentMode === 'installments';
  const isCustomInstallments = f => f?.repaymentMode === 'custom-installments';
  const isMonthly = f => f?.repaymentMode === 'monthly-bullet' || isInstallments(f) || isCustomInstallments(f);
  function valid(f) {
    if (!dateParts(f?.receivedDate) || !Number.isFinite(f.receivedAmount) || f.receivedAmount <= 0 || typeof f.card !== 'string' || !f.card.trim() || f.card.length > 100) return false;
    if (isCustomInstallments(f)) {
      if (!Array.isArray(f.customInstallments) || f.customInstallments.length < 1 || f.customInstallments.length > 240) return false;
      let priorDate=f.receivedDate,total=0;
      for(const row of f.customInstallments){
        if(!validDate(row?.date)||row.date<f.receivedDate||row.date<=priorDate||!Number.isFinite(Number(row.amount))||Number(row.amount)<=0)return false;
        total+=toCents(row.amount);priorDate=row.date;
      }
      return Number.isSafeInteger(total)&&total>=toCents(f.receivedAmount);
    }
    return !!dateParts(f.firstDueDate) && !!dateParts(f.receivedDate) && f.firstDueDate >= f.receivedDate && Number.isFinite(f.receivedAmount) && f.receivedAmount > 0 && Number.isFinite(f.interestValue) && f.interestValue >= 0 && Number.isInteger(f.monthCount) && f.monthCount >= 1 && f.monthCount <= 240 && typeof f.card === 'string' && f.card.trim().length > 0 && f.card.length <= 100 && Number.isSafeInteger(Math.round((f.receivedAmount + round(f.receivedAmount * f.interestValue / 100) * f.monthCount) * 100));
  }
  function schedule(f) {
    if (!isMonthly(f) || !valid(f)) return [];
    if(isCustomInstallments(f)){
      let paidCents=Math.max(0,toCents(Number(f.paid||0)));
      return f.customInstallments.map((row,index)=>{
        const amountCents=toCents(row.amount),paid=Math.min(paidCents,amountCents);paidCents-=paid;
        return {number:index+1,date:row.date,interest:0,capital:0,amount:amountCents/100,paid:paid/100,remaining:(amountCents-paid)/100};
      });
    }
    const [y,m,d] = dateParts(f.firstDueDate), interest = round(f.receivedAmount * f.interestValue / 100);
    const principalCents = Math.round(f.receivedAmount*100);
    let paidCents = Math.max(0,Math.round(Number(f.paid || 0)*100));
    return Array.from({length:f.monthCount},(_,index) => {
      const target = new Date(y,m-1+index,1), day = Math.min(d,new Date(target.getFullYear(),target.getMonth()+1,0).getDate());
      const date = `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const capital = isInstallments(f) ? (Math.floor(principalCents/f.monthCount) + (index < principalCents%f.monthCount ? 1 : 0))/100 : index === f.monthCount-1 ? round(f.receivedAmount) : 0, amount = round(interest+capital);
      const installmentCents = Math.round(amount*100), applied = Math.min(paidCents,installmentCents);paidCents -= applied;
      return {number:index+1,date,interest,capital,amount,paid:applied/100,remaining:(installmentCents-applied)/100};
    });
  }
  function totals(f) {
    const rows=schedule({...f,paid:0});
    if(isCustomInstallments(f)){const total=round(rows.reduce((n,r)=>n+r.amount,0));return {interest:round(total-f.receivedAmount),total,monthlyInterest:0};}
    return {interest:round(rows.reduce((n,r)=>n+r.interest,0)),total:round(rows.reduce((n,r)=>n+r.amount,0)),monthlyInterest:rows[0]?.interest || 0};
  }
  globalThis.ReceivedFinancing = {isMonthly,isInstallments,isCustomInstallments,valid,schedule,totals,nextMonthDate};
})();
