/**
 * 금융경제교실 학급관리프로그램 - 원장(Ledger) 및 데이터 스토어 엔진
 * 모든 화폐 이동은 불변 트랜잭션(Ledger)으로 기록되며 원자적 검증을 거칩니다.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'class_economy_app_v1';

  const TX_TYPES = {
    INIT: '초기화',
    SALARY: '급여',
    TAX_INCOME: '소득세',
    TAX_VAT: '부가세',
    TAX_INVOICE: '정기세금',
    TREASURY_SPEND: '국고지출',
    REWARD: '상금/칭찬',
    FINE: '벌금/과태료',
    SAVINGS_DEPOSIT: '예적금가입',
    SAVINGS_MATURITY: '예적금만기',
    SAVINGS_CANCEL: '예적금해지',
    STORE_BUY: '상점구매',
    STOCK_BUY: '주식매수',
    STOCK_SELL: '주식매도',
    P2P_TRANSFER: '학생송금',
    GROUP_REWARD: '모둠상금',
    GROUP_FINE: '모둠과태료',
    GROUP_CONTRIBUTE: '모둠출자',
    GROUP_DISTRIBUTE: '모둠분배'
  };

  function generateId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function formatDate(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function createEmptyState() {
    return {
      classroom: {
        id: 'cls_default',
        name: '3학년 1반 경제교실',
        classCode: '5010',
        teacherPin: '0000',
        currencyName: '포인트',
        currencyUnit: '포인트',
        initialCapital: 1000,
        incomeTaxRate: 10, // %
        vatRate: 10, // %
        allowNegativeOnFine: true,
        p2pDailyLimit: 500
      },
      treasury: {
        accountId: 'acc_treasury',
        balance: 0
      },
      jobs: [], // { id, title, description, salary, cycle: 'weekly'|'monthly' }
      students: [], // { id, number, name, pin, jobId, accountId, creditScore, createdAt }
      accounts: {
        acc_treasury: { id: 'acc_treasury', ownerId: 'treasury', type: 'TREASURY', balance: 0 }
      },
      transactions: [], // { id, fromAccountId, toAccountId, amount, type, memo, meta, createdAt, balanceAfterFrom, balanceAfterTo }
      payslips: [], // { id, studentId, jobTitle, grossAmount, taxAmount, netAmount, memo, createdAt }
      savingsProducts: [], // { id, name, type: 'DEPOSIT'|'INSTALLMENT', durationDays, interestRate, earlyCancelPenaltyRate, minAmount, maxAmount, active }
      savingsSubscriptions: [], // { id, productId, productName, studentId, principal, interestRate, startDate, maturityDate, status: 'ACTIVE'|'MATURED'|'CANCELLED', expectedPayout }
      taxInvoices: [], // { id, title, studentId, amount, dueDate, status: 'UNPAID'|'PAID', paidAt }
      storeItems: [], // { id, name, description, price, stock, maxPerStudent, active, icon }
      coupons: [], // { id, itemId, itemName, studentId, status: 'UNUSED'|'REQUESTED'|'USED', purchasedAt, usedAt }
      stocks: [], // { id, symbol, name, description, currentPrice, previousPrice, history: [{ price, date }] }
      stockHoldings: [], // { id, stockId, studentId, quantity, avgBuyPrice }
      stockNews: [], // { id, title, content, stockId, createdAt }
      groups: [] // { id, name, description, leaderId, memberIds: [], accountId, notes: [{ id, authorName, content, createdAt }], createdAt }
    };
  }

  function createDemoState() {
    const state = createEmptyState();
    state.classroom = {
      id: 'cls_demo',
      name: '3학년 1반 행복경제교실',
      classCode: '5010',
      teacherPin: '0000',
      currencyName: '포인트',
      currencyUnit: '포인트',
      initialCapital: 1000,
      incomeTaxRate: 10,
      vatRate: 10,
      allowNegativeOnFine: true,
      p2pDailyLimit: 500
    };

    // 직업 (1인 1역)
    const jobs = [
      { id: 'job_banker', title: '은행원', description: '학급 예·적금 안내 및 통장 정리 지원', salary: 600, cycle: 'weekly' },
      { id: 'job_tax', title: '세무서장', description: '세금 납부 확인 및 국고 사용 기록', salary: 600, cycle: 'weekly' },
      { id: 'job_env', title: '환경지킴이', description: '교실 분리수거 및 환기 관리', salary: 500, cycle: 'weekly' },
      { id: 'job_book', title: '도서부장', description: '학급 문고 정리 및 대여 관리', salary: 500, cycle: 'weekly' },
      { id: 'job_energy', title: '에너지지킴이', description: '소등 및 전자기기 전원 관리', salary: 450, cycle: 'weekly' }
    ];
    state.jobs = jobs;

    // 학생 6명 샘플
    const sampleStudents = [
      { number: 1, name: '김민준', jobId: 'job_banker', creditScore: 780 },
      { number: 2, name: '이서연', jobId: 'job_tax', creditScore: 820 },
      { number: 3, name: '박도윤', jobId: 'job_env', creditScore: 710 },
      { number: 4, name: '최지우', jobId: 'job_book', creditScore: 750 },
      { number: 5, name: '정하은', jobId: 'job_energy', creditScore: 690 },
      { number: 6, name: '강현우', jobId: 'job_env', creditScore: 730 }
    ];

    sampleStudents.forEach(function (s) {
      const stuId = 'stu_' + s.number;
      const accId = 'acc_' + stuId;
      state.students.push({
        id: stuId,
        number: s.number,
        name: s.name,
        pin: '1234',
        jobId: s.jobId,
        accountId: accId,
        creditScore: s.creditScore,
        createdAt: nowIso()
      });
      state.accounts[accId] = {
        id: accId,
        ownerId: stuId,
        type: 'CHECKING',
        balance: 0
      };
    });

    // 예적금 상품
    state.savingsProducts = [
      {
        id: 'sav_1',
        name: '2주 튼튼 정기예금',
        type: 'DEPOSIT',
        durationDays: 14,
        interestRate: 10,
        earlyCancelPenaltyRate: 5,
        minAmount: 200,
        maxAmount: 5000,
        active: true
      },
      {
        id: 'sav_2',
        name: '4주 꿈나무 적금',
        type: 'INSTALLMENT',
        durationDays: 28,
        interestRate: 20,
        earlyCancelPenaltyRate: 10,
        minAmount: 300,
        maxAmount: 10000,
        active: true
      }
    ];

    // 상점 상품
    state.storeItems = [
      { id: 'item_1', name: '자리 바꾸기 우선권', description: '다음 자리 배치 시 원하는 자리를 먼저 고릅니다.', price: 800, stock: 5, maxPerStudent: 1, active: true, icon: '🪑' },
      { id: 'item_2', name: '숙제 1회 면제권', description: '배움공책/일기 숙제 1회를 면제받습니다.', price: 1200, stock: 3, maxPerStudent: 1, active: true, icon: '📝' },
      { id: 'item_3', name: '급식 1등 우선권', description: '점심시간 급식 줄 맨 앞에 설 수 있습니다.', price: 400, stock: 10, maxPerStudent: 2, active: true, icon: '🍱' },
      { id: 'item_4', name: '달콤 간식 교환권', description: '선생님 간식 창고에서 간식 1개를 고릅니다.', price: 300, stock: 20, maxPerStudent: 3, active: true, icon: '🍪' }
    ];

    // 모의 주식 종목
    const baseDate = new Date();
    const dMinus2 = new Date(baseDate.getTime() - 2 * 86400000).toISOString();
    const dMinus1 = new Date(baseDate.getTime() - 1 * 86400000).toISOString();
    const dNow = baseDate.toISOString();

    state.stocks = [
      {
        id: 'stk_1',
        symbol: 'ORDER',
        name: '우리반 질서 지수',
        description: '복도 보행 및 수업 태도 점수에 연동되는 우량주',
        currentPrice: 120,
        previousPrice: 100,
        history: [
          { price: 95, date: dMinus2 },
          { price: 100, date: dMinus1 },
          { price: 120, date: dNow }
        ]
      },
      {
        id: 'stk_2',
        symbol: 'FOOD',
        name: '급식 잔반제로',
        description: '우리 반 잔반 없는 날 달성률에 따라 등락하는 테마주',
        currentPrice: 85,
        previousPrice: 90,
        history: [
          { price: 100, date: dMinus2 },
          { price: 90, date: dMinus1 },
          { price: 85, date: dNow }
        ]
      },
      {
        id: 'stk_3',
        symbol: 'BOOK',
        name: '아침독서 엔터',
        description: '학급 누적 독서량 증가 시 상승하는 성장주',
        currentPrice: 150,
        previousPrice: 140,
        history: [
          { price: 130, date: dMinus2 },
          { price: 140, date: dMinus1 },
          { price: 150, date: dNow }
        ]
      }
    ];

    state.stockNews = [
      {
        id: 'news_1',
        title: '[속보] 3학년 1반 복도 질서 최우수 학급 선정!',
        content: '이번 주 복도 질서 점수가 만점을 기록하며 우리반 질서 지수 주가가 20% 상승했습니다.',
        stockId: 'stk_1',
        createdAt: dNow
      }
    ];

    // 초기 자본금 및 1회 급여 시뮬레이션 원장 기록
    const engine = new LedgerEngine(state);
    state.students.forEach(function (stu) {
      engine.mintToStudent(stu.id, state.classroom.initialCapital, TX_TYPES.INIT, '학급 경제 개시 초기 자본금');
    });
    // 샘플 급여 1회 지급
    engine.runBatchPayroll(state.students.map(function (s) { return s.id; }), '1주차 1인 1역 급여');
    // 샘플 정기 세금 고지서 (1번, 3번 학생에게 자리세 고지)
    engine.issueTaxInvoice('12월 자리 임대료', ['stu_1', 'stu_2', 'stu_3', 'stu_4', 'stu_5', 'stu_6'], 100, new Date(Date.now() + 7 * 86400000).toISOString());
    // 1번 학생 세금 납부 완료 처리
    const firstInv = state.taxInvoices.find(function (i) { return i.studentId === 'stu_1'; });
    if (firstInv) {
      engine.payTaxInvoice(firstInv.id, 'stu_1');
    }

    // 샘플 모둠 활동방 2개 생성
    const g1 = engine.createGroup('1모둠 · 새싹은행팀', '학급 절약 캠페인 및 저축 아이디어 모둠', ['stu_1', 'stu_2', 'stu_3'], 'stu_1');
    engine.rewardGroup(g1.id, 600, '협동 미션 1단계 완료 보너스');
    engine.postGroupNote(g1.id, '1번 김민준', '우리 모둠 이번 주 목표는 전원 적금 가입하기!');

    const g2 = engine.createGroup('2모둠 · 황금경제팀', '학급 상점 기획 및 분리수거 캠페인 모둠', ['stu_4', 'stu_5', 'stu_6'], 'stu_4');
    engine.rewardGroup(g2.id, 500, '모둠 규칙 정하기 완료');
    engine.postGroupNote(g2.id, '4번 최지우', '다음 상점 아이디어 회의해요.');

    return engine.state;
  }

  function LedgerEngine(initialState) {
    this.state = initialState || createEmptyState();
  }

  LedgerEngine.prototype.save = function () {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.error('Failed to save state:', e);
      if (typeof this.onSaveError === 'function') this.onSaveError(e);
    }
  };

  LedgerEngine.prototype.getStudent = function (studentId) {
    return this.state.students.find(function (s) { return s.id === studentId; }) || null;
  };

  LedgerEngine.prototype.getAccount = function (accountId) {
    return this.state.accounts[accountId] || null;
  };

  LedgerEngine.prototype.getStudentBalance = function (studentId) {
    const stu = this.getStudent(studentId);
    if (!stu) return 0;
    const acc = this.getAccount(stu.accountId);
    return acc ? acc.balance : 0;
  };

  LedgerEngine.prototype.getStudentSavingsTotal = function (studentId) {
    return this.state.savingsSubscriptions
      .filter(function (sub) { return sub.studentId === studentId && sub.status === 'ACTIVE'; })
      .reduce(function (sum, sub) { return sum + sub.principal; }, 0);
  };

  LedgerEngine.prototype.getStudentStockValue = function (studentId) {
    const stocks = this.state.stocks;
    return this.state.stockHoldings
      .filter(function (h) { return h.studentId === studentId && h.quantity > 0; })
      .reduce(function (sum, h) {
        const stk = stocks.find(function (s) { return s.id === h.stockId; });
        return sum + (stk ? stk.currentPrice * h.quantity : 0);
      }, 0);
  };

  LedgerEngine.prototype.getTreasuryBalance = function () {
    const acc = this.state.accounts[this.state.treasury.accountId];
    return acc ? acc.balance : 0;
  };

  LedgerEngine.prototype.getTotalMoneySupply = function () {
    let totalChecking = 0;
    const self = this;
    this.state.students.forEach(function (s) {
      totalChecking += self.getStudentBalance(s.id);
    });
    const totalSavings = this.state.savingsSubscriptions
      .filter(function (sub) { return sub.status === 'ACTIVE'; })
      .reduce(function (sum, sub) { return sum + sub.principal; }, 0);
    const totalGroups = (this.state.groups || []).reduce(function (sum, g) {
      return sum + self.getGroupBalance(g.id);
    }, 0);
    return {
      checking: totalChecking,
      savings: totalSavings,
      groups: totalGroups,
      treasury: this.getTreasuryBalance(),
      total: totalChecking + totalSavings + totalGroups
    };
  };

  /**
   * 원자적 원장 트랜잭션 실행
   * fromAccountId가 'CENTRAL_BANK'이면 화폐 발행(Mint), toAccountId가 'CENTRAL_BANK'이면 화폐 소각(Burn)
   */
  LedgerEngine.prototype.recordTransaction = function (params) {
    const amount = Math.round(Number(params.amount));
    if (!amount || amount <= 0) {
      throw new Error('금액은 0보다 큰 정수여야 합니다.');
    }

    const fromId = params.fromAccountId;
    const toId = params.toAccountId;
    const allowNegative = Boolean(params.allowNegative);

    let fromAcc = fromId === 'CENTRAL_BANK' ? null : this.getAccount(fromId);
    let toAcc = toId === 'CENTRAL_BANK' ? null : this.getAccount(toId);

    if (fromId !== 'CENTRAL_BANK' && !fromAcc) {
      throw new Error('출금 계좌를 찾을 수 없습니다.');
    }
    if (toId !== 'CENTRAL_BANK' && !toAcc) {
      throw new Error('입금 계좌를 찾을 수 없습니다.');
    }
    if (fromAcc && !allowNegative && fromAcc.balance < amount) {
      throw new Error('잔액이 부족합니다.');
    }

    if (fromAcc) {
      fromAcc.balance -= amount;
    }
    if (toAcc) {
      toAcc.balance += amount;
    }

    // 국고 잔액 동기화
    if (this.state.accounts[this.state.treasury.accountId]) {
      this.state.treasury.balance = this.state.accounts[this.state.treasury.accountId].balance;
    }

    const tx = {
      id: generateId('tx'),
      fromAccountId: fromId,
      toAccountId: toId,
      amount: amount,
      type: params.type || '기타',
      memo: params.memo || '',
      meta: params.meta || {},
      balanceAfterFrom: fromAcc ? fromAcc.balance : null,
      balanceAfterTo: toAcc ? toAcc.balance : null,
      createdAt: nowIso()
    };

    this.state.transactions.unshift(tx);
    return tx;
  };

  LedgerEngine.prototype.mintToStudent = function (studentId, amount, type, memo) {
    const stu = this.getStudent(studentId);
    if (!stu) throw new Error('학생을 찾을 수 없습니다.');
    const tx = this.recordTransaction({
      fromAccountId: 'CENTRAL_BANK',
      toAccountId: stu.accountId,
      amount: amount,
      type: type || TX_TYPES.REWARD,
      memo: memo || ''
    });
    this.save();
    return tx;
  };

  // 설정 전이거나 예전 데이터면 기본 100
  LedgerEngine.prototype.getLateFine = function () {
    return Number(this.state.classroom.lateFine) || 100;
  };

  LedgerEngine.prototype.chargeFineFromStudent = function (studentId, amount, memo) {
    const stu = this.getStudent(studentId);
    if (!stu) throw new Error('학생을 찾을 수 없습니다.');
    const tx = this.recordTransaction({
      fromAccountId: stu.accountId,
      toAccountId: this.state.treasury.accountId,
      amount: amount,
      type: TX_TYPES.FINE,
      memo: memo || '학급 과태료',
      allowNegative: this.state.classroom.allowNegativeOnFine
    });
    // 벌금 시 신용점수 소폭 하락
    stu.creditScore = Math.max(300, (stu.creditScore || 700) - 10);
    this.save();
    return tx;
  };

  /**
   * 이번 지급 주기(주급: 월요일 시작 이번 주, 월급: 이번 달)에 이미 급여를 받은 학생 목록
   */
  LedgerEngine.prototype.getAlreadyPaidStudents = function (studentIds) {
    const self = this;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));

    return studentIds.map(function (id) { return self.getStudent(id); }).filter(function (stu) {
      if (!stu || !stu.jobId) return false;
      const job = self.state.jobs.find(function (j) { return j.id === stu.jobId; });
      if (!job) return false;
      const periodStart = job.cycle === 'monthly' ? monthStart : weekStart;
      return self.state.payslips.some(function (p) {
        return p.studentId === stu.id && new Date(p.createdAt) >= periodStart;
      });
    });
  };

  LedgerEngine.prototype.runBatchPayroll = function (studentIds, memo) {
    const results = [];
    const taxRate = Number(this.state.classroom.incomeTaxRate || 0);
    const self = this;

    studentIds.forEach(function (stuId) {
      const stu = self.getStudent(stuId);
      if (!stu || !stu.jobId) return;
      const job = self.state.jobs.find(function (j) { return j.id === stu.jobId; });
      if (!job || job.salary <= 0) return;

      const gross = Math.round(job.salary);
      const tax = Math.round((gross * taxRate) / 100);
      const net = gross - tax;

      if (net > 0) {
        self.recordTransaction({
          fromAccountId: 'CENTRAL_BANK',
          toAccountId: stu.accountId,
          amount: net,
          type: TX_TYPES.SALARY,
          memo: (memo || '정기 급여') + ' (' + job.title + ')'
        });
      }
      if (tax > 0) {
        self.recordTransaction({
          fromAccountId: 'CENTRAL_BANK',
          toAccountId: self.state.treasury.accountId,
          amount: tax,
          type: TX_TYPES.TAX_INCOME,
          memo: stu.name + ' 소득세 원천징수 (' + taxRate + '%)'
        });
      }

      const slip = {
        id: generateId('slip'),
        studentId: stu.id,
        jobTitle: job.title,
        grossAmount: gross,
        taxAmount: tax,
        netAmount: net,
        memo: memo || '정기 급여',
        createdAt: nowIso()
      };
      self.state.payslips.unshift(slip);
      results.push(slip);
    });

    this.save();
    return results;
  };

  LedgerEngine.prototype.subscribeSavings = function (studentId, productId, amount) {
    const stu = this.getStudent(studentId);
    const product = this.state.savingsProducts.find(function (p) { return p.id === productId && p.active; });
    if (!stu) throw new Error('학생을 찾을 수 없습니다.');
    if (!product) throw new Error('유효한 예·적금 상품이 아닙니다.');

    const amt = Math.round(Number(amount));
    if (amt < product.minAmount || amt > product.maxAmount) {
      throw new Error(`가입 금액은 ${product.minAmount} ~ ${product.maxAmount} 사이여야 합니다.`);
    }

    this.recordTransaction({
      fromAccountId: stu.accountId,
      toAccountId: 'CENTRAL_BANK',
      amount: amt,
      type: TX_TYPES.SAVINGS_DEPOSIT,
      memo: product.name + ' 가입'
    });

    const start = new Date();
    const maturity = new Date(start.getTime() + product.durationDays * 86400000);
    const interest = Math.round((amt * product.interestRate) / 100);

    const sub = {
      id: generateId('sub'),
      productId: product.id,
      productName: product.name,
      studentId: stu.id,
      principal: amt,
      interestRate: product.interestRate,
      startDate: start.toISOString(),
      maturityDate: maturity.toISOString(),
      status: 'ACTIVE',
      expectedPayout: amt + interest
    };

    this.state.savingsSubscriptions.unshift(sub);
    this.save();
    return sub;
  };

  // 만기일 당일 0시부터 만기로 처리 (가입 시각과 무관)
  LedgerEngine.prototype.isSavingsMatured = function (sub) {
    const m = new Date(sub.maturityDate);
    return new Date() >= new Date(m.getFullYear(), m.getMonth(), m.getDate());
  };

  LedgerEngine.prototype.settleSavings = function (subscriptionId, isEarlyCancel) {
    const sub = this.state.savingsSubscriptions.find(function (s) { return s.id === subscriptionId; });
    if (!sub || sub.status !== 'ACTIVE') throw new Error('정산 가능한 활성 예·적금이 아닙니다.');
    if (!isEarlyCancel && !this.isSavingsMatured(sub)) {
      throw new Error(`아직 만기 전입니다. (만기일 ${formatShortDate(sub.maturityDate)})`);
    }

    const stu = this.getStudent(sub.studentId);
    if (!stu) throw new Error('학생을 찾을 수 없습니다.');

    const product = this.state.savingsProducts.find(function (p) { return p.id === sub.productId; });
    let payout = sub.expectedPayout;
    let txType = TX_TYPES.SAVINGS_MATURITY;
    let memo = sub.productName + ' 만기 정산';

    if (isEarlyCancel) {
      const penaltyRate = product ? product.earlyCancelPenaltyRate : 5;
      const penalty = Math.round((sub.principal * penaltyRate) / 100);
      payout = Math.max(0, sub.principal - penalty);
      sub.status = 'CANCELLED';
      txType = TX_TYPES.SAVINGS_CANCEL;
      memo = sub.productName + ' 중도해지 (수수료 ' + penalty + ')';
    } else {
      sub.status = 'MATURED';
      stu.creditScore = Math.min(1000, (stu.creditScore || 700) + 15);
    }

    if (payout > 0) {
      this.recordTransaction({
        fromAccountId: 'CENTRAL_BANK',
        toAccountId: stu.accountId,
        amount: payout,
        type: txType,
        memo: memo
      });
    }

    this.save();
    return sub;
  };

  LedgerEngine.prototype.issueTaxInvoice = function (title, studentIds, amount, dueDateIso) {
    const amt = Math.round(Number(amount));
    if (!title || amt <= 0) throw new Error('세금 제목과 금액을 확인해 주세요.');
    const self = this;
    const created = [];
    studentIds.forEach(function (stuId) {
      if (!self.getStudent(stuId)) return;
      const inv = {
        id: generateId('tax'),
        title: title,
        studentId: stuId,
        amount: amt,
        dueDate: dueDateIso || new Date(Date.now() + 7 * 86400000).toISOString(),
        status: 'UNPAID',
        paidAt: null
      };
      self.state.taxInvoices.unshift(inv);
      created.push(inv);
    });
    this.save();
    return created;
  };

  LedgerEngine.prototype.payTaxInvoice = function (invoiceId, studentId) {
    const inv = this.state.taxInvoices.find(function (i) { return i.id === invoiceId; });
    if (!inv || inv.status !== 'UNPAID') throw new Error('납부할 수 없는 고지서입니다.');
    if (studentId && inv.studentId !== studentId) throw new Error('본인의 고지서만 납부할 수 있습니다.');

    const stu = this.getStudent(inv.studentId);
    if (!stu) throw new Error('학생을 찾을 수 없습니다.');

    this.recordTransaction({
      fromAccountId: stu.accountId,
      toAccountId: this.state.treasury.accountId,
      amount: inv.amount,
      type: TX_TYPES.TAX_INVOICE,
      memo: inv.title + ' 납부 (' + stu.name + ')'
    });

    inv.status = 'PAID';
    inv.paidAt = nowIso();
    stu.creditScore = Math.min(1000, (stu.creditScore || 700) + 10);
    this.save();
    return inv;
  };

  LedgerEngine.prototype.spendTreasury = function (amount, memo) {
    const amt = Math.round(Number(amount));
    if (amt <= 0) throw new Error('지출 금액을 확인해 주세요.');
    const tx = this.recordTransaction({
      fromAccountId: this.state.treasury.accountId,
      toAccountId: 'CENTRAL_BANK',
      amount: amt,
      type: TX_TYPES.TREASURY_SPEND,
      memo: memo || '학급 공공 지출'
    });
    this.save();
    return tx;
  };

  LedgerEngine.prototype.buyStoreItem = function (studentId, itemId) {
    const stu = this.getStudent(studentId);
    const item = this.state.storeItems.find(function (i) { return i.id === itemId && i.active; });
    if (!stu) throw new Error('학생을 찾을 수 없습니다.');
    if (!item) throw new Error('판매 중인 상품이 아닙니다.');
    if (item.stock <= 0) throw new Error('재고가 소진되었습니다.');

    const ownedCount = this.state.coupons.filter(function (c) {
      return c.studentId === studentId && c.itemId === itemId && c.status !== 'USED';
    }).length;
    if (item.maxPerStudent && ownedCount >= item.maxPerStudent) {
      throw new Error(`1인당 최대 ${item.maxPerStudent}개까지만 보유할 수 있습니다.`);
    }

    const vatRate = Number(this.state.classroom.vatRate || 0);
    const vat = Math.round((item.price * vatRate) / 100);
    const totalCost = item.price + vat;

    if (this.getStudentBalance(studentId) < totalCost) {
      throw new Error(`잔액이 부족합니다. (필요 금액: ${totalCost}, 부가세 ${vat} 포함)`);
    }

    // 상품 원가는 중앙은행으로, 부가세는 국고로 분리 기록
    this.recordTransaction({
      fromAccountId: stu.accountId,
      toAccountId: 'CENTRAL_BANK',
      amount: item.price,
      type: TX_TYPES.STORE_BUY,
      memo: item.name + ' 구매'
    });

    if (vat > 0) {
      this.recordTransaction({
        fromAccountId: stu.accountId,
        toAccountId: this.state.treasury.accountId,
        amount: vat,
        type: TX_TYPES.TAX_VAT,
        memo: item.name + ' 부가세 (' + vatRate + '%)'
      });
    }

    item.stock -= 1;
    const coupon = {
      id: generateId('cpn'),
      itemId: item.id,
      itemName: item.name,
      icon: item.icon || '🎟️',
      studentId: stu.id,
      status: 'UNUSED',
      purchasedAt: nowIso(),
      usedAt: null
    };
    this.state.coupons.unshift(coupon);
    this.save();
    return coupon;
  };

  LedgerEngine.prototype.requestUseCoupon = function (couponId, studentId) {
    const cpn = this.state.coupons.find(function (c) { return c.id === couponId && c.studentId === studentId; });
    if (!cpn || cpn.status !== 'UNUSED') throw new Error('사용 요청할 수 없는 쿠폰입니다.');
    cpn.status = 'REQUESTED';
    this.save();
    return cpn;
  };

  LedgerEngine.prototype.approveCoupon = function (couponId) {
    const cpn = this.state.coupons.find(function (c) { return c.id === couponId; });
    if (!cpn || cpn.status === 'USED') throw new Error('이미 사용된 쿠폰입니다.');
    cpn.status = 'USED';
    cpn.usedAt = nowIso();
    this.save();
    return cpn;
  };

  LedgerEngine.prototype.tradeStock = function (studentId, stockId, side, quantity) {
    const stu = this.getStudent(studentId);
    const stk = this.state.stocks.find(function (s) { return s.id === stockId; });
    const qty = Math.round(Number(quantity));
    if (!stu || !stk) throw new Error('학생 또는 종목 정보를 찾을 수 없습니다.');
    if (!qty || qty <= 0) throw new Error('수량은 1주 이상이어야 합니다.');

    let holding = this.state.stockHoldings.find(function (h) {
      return h.studentId === studentId && h.stockId === stockId;
    });

    const totalAmount = stk.currentPrice * qty;

    if (side === 'BUY') {
      this.recordTransaction({
        fromAccountId: stu.accountId,
        toAccountId: 'CENTRAL_BANK',
        amount: totalAmount,
        type: TX_TYPES.STOCK_BUY,
        memo: `${stk.name} ${qty}주 매수 (@${stk.currentPrice})`
      });
      if (!holding) {
        holding = { id: generateId('hld'), stockId: stockId, studentId: studentId, quantity: 0, avgBuyPrice: 0 };
        this.state.stockHoldings.push(holding);
      }
      const prevCost = holding.quantity * holding.avgBuyPrice;
      holding.quantity += qty;
      holding.avgBuyPrice = Math.round((prevCost + totalAmount) / holding.quantity);
    } else if (side === 'SELL') {
      if (!holding || holding.quantity < qty) {
        throw new Error('보유 수량이 부족합니다.');
      }
      this.recordTransaction({
        fromAccountId: 'CENTRAL_BANK',
        toAccountId: stu.accountId,
        amount: totalAmount,
        type: TX_TYPES.STOCK_SELL,
        memo: `${stk.name} ${qty}주 매도 (@${stk.currentPrice})`
      });
      holding.quantity -= qty;
    } else {
      throw new Error('잘못된 주문 유형입니다.');
    }

    this.save();
    return holding;
  };

  LedgerEngine.prototype.updateStockPrice = function (stockId, newPrice, newsTitle, newsContent) {
    const stk = this.state.stocks.find(function (s) { return s.id === stockId; });
    const price = Math.round(Number(newPrice));
    if (!stk || price <= 0) throw new Error('종목 또는 가격을 확인해 주세요.');

    stk.previousPrice = stk.currentPrice;
    stk.currentPrice = price;
    stk.history.push({ price: price, date: nowIso() });
    if (stk.history.length > 20) stk.history.shift();

    if (newsTitle) {
      this.state.stockNews.unshift({
        id: generateId('news'),
        title: newsTitle,
        content: newsContent || '',
        stockId: stk.id,
        createdAt: nowIso()
      });
    }
    this.save();
    return stk;
  };

  // 오늘 더 보낼 수 있는 금액 (한도 0은 송금 금지)
  LedgerEngine.prototype.getP2PRemainingToday = function (studentId) {
    const stu = this.getStudent(studentId);
    if (!stu) return 0;
    const setting = this.state.classroom.p2pDailyLimit;
    const limit = setting == null ? 500 : Number(setting) || 0;
    const today = new Date().toDateString();
    const sentToday = this.state.transactions.reduce(function (sum, tx) {
      const isMine = tx.type === TX_TYPES.P2P_TRANSFER && tx.fromAccountId === stu.accountId;
      return isMine && new Date(tx.createdAt).toDateString() === today ? sum + tx.amount : sum;
    }, 0);
    return Math.max(0, limit - sentToday);
  };

  LedgerEngine.prototype.transferP2P = function (fromStudentId, toStudentId, amount, memo) {
    if (fromStudentId === toStudentId) throw new Error('본인에게는 송금할 수 없습니다.');
    const fromStu = this.getStudent(fromStudentId);
    const toStu = this.getStudent(toStudentId);
    if (!fromStu || !toStu) throw new Error('송금 대상을 찾을 수 없습니다.');

    const amt = Math.round(Number(amount));
    const remaining = this.getP2PRemainingToday(fromStudentId);
    if (amt > remaining) {
      throw new Error(`하루 송금 한도를 초과했습니다. (오늘 남은 한도: ${remaining})`);
    }

    const tx = this.recordTransaction({
      fromAccountId: fromStu.accountId,
      toAccountId: toStu.accountId,
      amount: amt,
      type: TX_TYPES.P2P_TRANSFER,
      memo: `${fromStu.name} → ${toStu.name}${memo ? ': ' + memo : ''}`
    });
    this.save();
    return tx;
  };

  LedgerEngine.prototype.getGroup = function (groupId) {
    if (!this.state.groups) this.state.groups = [];
    return this.state.groups.find(function (g) { return g.id === groupId; }) || null;
  };

  LedgerEngine.prototype.getGroupBalance = function (groupId) {
    const grp = this.getGroup(groupId);
    if (!grp) return 0;
    const acc = this.getAccount(grp.accountId);
    return acc ? acc.balance : 0;
  };

  LedgerEngine.prototype.createGroup = function (name, description, memberIds, leaderId) {
    if (!this.state.groups) this.state.groups = [];
    if (!name) throw new Error('모둠 방 이름을 입력해 주세요.');
    const grpId = generateId('grp');
    const accId = 'acc_' + grpId;
    const uniqueMembers = Array.from(new Set(memberIds || []));
    const group = {
      id: grpId,
      name: name,
      description: description || '',
      leaderId: leaderId || uniqueMembers[0] || null,
      memberIds: uniqueMembers,
      accountId: accId,
      notes: [],
      createdAt: nowIso()
    };
    this.state.accounts[accId] = {
      id: accId,
      ownerId: grpId,
      type: 'GROUP',
      balance: 0
    };
    this.state.groups.push(group);
    this.save();
    return group;
  };

  LedgerEngine.prototype.rewardGroup = function (groupId, amount, memo) {
    const grp = this.getGroup(groupId);
    if (!grp) throw new Error('모둠을 찾을 수 없습니다.');
    const tx = this.recordTransaction({
      fromAccountId: 'CENTRAL_BANK',
      toAccountId: grp.accountId,
      amount: amount,
      type: TX_TYPES.GROUP_REWARD,
      memo: `[${grp.name}] ${memo || '모둠 활동 보상'}`
    });
    this.save();
    return tx;
  };

  LedgerEngine.prototype.fineGroup = function (groupId, amount, memo) {
    const grp = this.getGroup(groupId);
    if (!grp) throw new Error('모둠을 찾을 수 없습니다.');
    const tx = this.recordTransaction({
      fromAccountId: grp.accountId,
      toAccountId: this.state.treasury.accountId,
      amount: amount,
      type: TX_TYPES.GROUP_FINE,
      memo: `[${grp.name}] ${memo || '모둠 과태료'}`,
      allowNegative: this.state.classroom.allowNegativeOnFine
    });
    this.save();
    return tx;
  };

  LedgerEngine.prototype.contributeToGroup = function (studentId, groupId, amount, memo) {
    const stu = this.getStudent(studentId);
    const grp = this.getGroup(groupId);
    if (!stu || !grp) throw new Error('학생 또는 모둠 정보를 찾을 수 없습니다.');
    const tx = this.recordTransaction({
      fromAccountId: stu.accountId,
      toAccountId: grp.accountId,
      amount: amount,
      type: TX_TYPES.GROUP_CONTRIBUTE,
      memo: `${stu.name} → ${grp.name}${memo ? ': ' + memo : ''}`
    });
    this.save();
    return tx;
  };

  LedgerEngine.prototype.distributeGroupFunds = function (groupId) {
    const grp = this.getGroup(groupId);
    if (!grp) throw new Error('모둠을 찾을 수 없습니다.');
    const self = this;
    const members = (grp.memberIds || []).map(function (id) { return self.getStudent(id); }).filter(Boolean);
    if (!members.length) throw new Error('분배할 모둠원이 없습니다.');
    const balance = this.getGroupBalance(groupId);
    const share = Math.floor(balance / members.length);
    if (share <= 0) throw new Error('모둠원에게 균등 분배할 잔액이 부족합니다.');

    members.forEach(function (stu) {
      self.recordTransaction({
        fromAccountId: grp.accountId,
        toAccountId: stu.accountId,
        amount: share,
        type: TX_TYPES.GROUP_DISTRIBUTE,
        memo: `${grp.name} 공동 자금 균등 분배`
      });
    });
    this.save();
    return share;
  };

  /**
   * 모둠방 삭제: 남은 돈은 모둠원에게 균등 분배하고, 나누어떨어지지 않는 금액은 국고로 보냅니다.
   */
  LedgerEngine.prototype.deleteGroup = function (groupId) {
    const grp = this.getGroup(groupId);
    if (!grp) throw new Error('모둠을 찾을 수 없습니다.');
    if (this.getGroupBalance(groupId) < 0) {
      throw new Error('모둠 통장이 마이너스입니다. 잔액을 0 이상으로 맞춘 뒤 삭제해 주세요.');
    }

    const self = this;
    const memberCount = (grp.memberIds || []).filter(function (id) { return self.getStudent(id); }).length;
    const share = memberCount ? Math.floor(this.getGroupBalance(groupId) / memberCount) : 0;
    if (share > 0) this.distributeGroupFunds(groupId);

    const remainder = this.getGroupBalance(groupId);
    if (remainder > 0) {
      this.recordTransaction({
        fromAccountId: grp.accountId,
        toAccountId: this.state.treasury.accountId,
        amount: remainder,
        type: TX_TYPES.GROUP_DISTRIBUTE,
        memo: `${grp.name} 삭제 후 남은 금액 국고 귀속`
      });
    }

    this.state.groups = this.state.groups.filter(function (g) { return g.id !== groupId; });
    delete this.state.accounts[grp.accountId];
    this.save();
    return { share: share, remainder: remainder };
  };

  /**
   * 명단 초기화: 학생과 학생에게 딸린 기록, 모둠을 비웁니다.
   * 거래 원장, 국고, 직업·상품·종목 설정은 유지합니다.
   */
  LedgerEngine.prototype.resetRoster = function () {
    const state = this.state;
    state.students.concat(state.groups || []).forEach(function (owner) {
      delete state.accounts[owner.accountId];
    });
    state.students = [];
    state.groups = [];
    state.payslips = [];
    state.savingsSubscriptions = [];
    state.taxInvoices = [];
    state.coupons = [];
    state.stockHoldings = [];
    this.save();
  };

  LedgerEngine.prototype.postGroupNote = function (groupId, authorName, content) {
    const grp = this.getGroup(groupId);
    if (!grp) throw new Error('모둠을 찾을 수 없습니다.');
    if (!content) throw new Error('내용을 입력해 주세요.');
    if (!grp.notes) grp.notes = [];
    const note = {
      id: generateId('note'),
      authorName: authorName || '익명',
      content: content,
      createdAt: nowIso()
    };
    grp.notes.unshift(note);
    this.save();
    return note;
  };

  /**
   * 모둠 원고 저장: draftId가 없으면 새 원고, 있으면 기존 원고 수정 (모둠원이면 누구나 수정)
   */
  LedgerEngine.prototype.saveGroupDraft = function (groupId, draftId, studentId, title, content) {
    const grp = this.getGroup(groupId);
    const stu = this.getStudent(studentId);
    if (!grp) throw new Error('모둠을 찾을 수 없습니다.');
    if (!stu || (grp.memberIds || []).indexOf(studentId) === -1) throw new Error('모둠원만 원고를 쓸 수 있습니다.');
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) throw new Error('원고 제목을 입력해 주세요.');
    if (String(content || '').length > 10000) throw new Error('원고는 10,000자까지 쓸 수 있습니다.');

    if (!grp.drafts) grp.drafts = [];
    const name = `${stu.number}번 ${stu.name}`;
    let draft;
    if (draftId) {
      draft = grp.drafts.find(function (d) { return d.id === draftId; });
      if (!draft) throw new Error('원고를 찾을 수 없습니다.');
    } else {
      draft = { id: generateId('draft'), authorId: stu.id, authorName: name, createdAt: nowIso() };
      grp.drafts.unshift(draft);
    }
    draft.title = cleanTitle;
    draft.content = String(content || '');
    draft.updatedBy = name;
    draft.updatedAt = nowIso();
    this.save();
    return draft;
  };

  // studentId가 있으면 처음 쓴 학생만 삭제 가능, 없으면 교사 삭제
  LedgerEngine.prototype.deleteGroupDraft = function (groupId, draftId, studentId) {
    const grp = this.getGroup(groupId);
    const draft = grp && (grp.drafts || []).find(function (d) { return d.id === draftId; });
    if (!draft) throw new Error('원고를 찾을 수 없습니다.');
    if (studentId && draft.authorId !== studentId) throw new Error('처음 쓴 사람만 삭제할 수 있습니다.');
    grp.drafts = grp.drafts.filter(function (d) { return d.id !== draftId; });
    this.save();
  };

  function loadOrCreateEngine() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.classroom && parsed.accounts) {
          if (!parsed.groups) parsed.groups = [];
          // 예전 기본 학급명이 저장된 기기는 새 이름으로 변경 (직접 정한 이름은 유지)
          if (parsed.classroom.name === '5학년 1반 행복경제교실') parsed.classroom.name = '3학년 1반 행복경제교실';
          return new LedgerEngine(parsed);
        }
      }
    } catch (e) {
      console.warn('Failed to parse stored state, using demo state:', e);
    }
    const demo = createDemoState();
    const engine = new LedgerEngine(demo);
    engine.save();
    return engine;
  }

  global.ClassEconomyLedger = {
    TX_TYPES: TX_TYPES,
    generateId: generateId,
    formatDate: formatDate,
    formatShortDate: formatShortDate,
    createEmptyState: createEmptyState,
    createDemoState: createDemoState,
    LedgerEngine: LedgerEngine,
    loadOrCreateEngine: loadOrCreateEngine
  };
})(window);
