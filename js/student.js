/**
 * 학생 모드 (경제 주체) 화면 및 액션
 */
(function (global) {
  'use strict';

  const L = global.ClassEconomyLedger;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmt(num, unit) {
    return Number(num || 0).toLocaleString('ko-KR') + (unit ? ' ' + unit : '');
  }

  const StudentModule = {
    navItems: [
      { id: 'wallet', label: '👛 내 지갑' },
      { id: 'groups', label: '🏕️ 우리 모둠방' },
      { id: 'bank', label: '🏦 은행 · 예적금' },
      { id: 'tax', label: '🧾 세금 · 국고' },
      { id: 'store', label: '🛍️ 상점 · 쿠폰' },
      { id: 'stocks', label: '📈 모의 투자' }
    ],

    render: function (tabId, ctx) {
      const container = ctx.mainEl;
      switch (tabId) {
        case 'wallet':
          this.renderWallet(container, ctx);
          break;
        case 'groups':
          this.renderGroups(container, ctx);
          break;
        case 'bank':
          this.renderBank(container, ctx);
          break;
        case 'tax':
          this.renderTax(container, ctx);
          break;
        case 'store':
          this.renderStore(container, ctx);
          break;
        case 'stocks':
          this.renderStocks(container, ctx);
          break;
        default:
          this.renderWallet(container, ctx);
      }
    },

    renderWallet: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const stu = engine.getStudent(ctx.session.studentId);
      if (!stu) return;

      const unit = state.classroom.currencyUnit;
      const cash = engine.getStudentBalance(stu.id);
      const savings = engine.getStudentSavingsTotal(stu.id);
      const stockVal = engine.getStudentStockValue(stu.id);
      const totalAsset = cash + savings + stockVal;
      const job = state.jobs.find(function (j) { return j.id === stu.jobId; });

      const myTxs = state.transactions.filter(function (tx) {
        return tx.fromAccountId === stu.accountId || tx.toAccountId === stu.accountId;
      }).slice(0, 15);

      const txRows = myTxs.map(function (tx) {
        const isIncoming = tx.toAccountId === stu.accountId;
        const sign = isIncoming ? '+' : '-';
        const cls = isIncoming ? 'text-plus' : 'text-minus';
        const balAfter = isIncoming ? tx.balanceAfterTo : tx.balanceAfterFrom;
        return `
          <tr>
            <td>${L.formatDate(tx.createdAt)}</td>
            <td><span class="badge badge-blue">${esc(tx.type)}</span></td>
            <td>${esc(tx.memo)}</td>
            <td class="text-right ${cls}">${sign}${fmt(tx.amount, unit)}</td>
            <td class="text-right">${balAfter != null ? fmt(balAfter, unit) : '-'}</td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="5" class="text-center text-muted">거래 내역이 없습니다.</td></tr>';

      const mySlips = state.payslips.filter(function (p) { return p.studentId === stu.id; }).slice(0, 5);
      const slipRows = mySlips.map(function (p) {
        return `
          <tr>
            <td>${L.formatShortDate(p.createdAt)}</td>
            <td>${esc(p.jobTitle)}</td>
            <td class="text-right">${fmt(p.grossAmount, unit)}</td>
            <td class="text-right text-minus">-${fmt(p.taxAmount, unit)}</td>
            <td class="text-right text-plus"><strong>${fmt(p.netAmount, unit)}</strong></td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="5" class="text-center text-muted">급여명세서가 없습니다.</td></tr>';

      container.innerHTML = `
        <div class="page-header">
          <h2>${stu.number}번 ${esc(stu.name)}의 지갑</h2>
          <div class="page-actions">
            <button class="btn btn-primary" id="btn-p2p-send">💸 친구에게 송금</button>
            <button class="btn btn-outline" id="btn-change-pin">🔐 PIN 변경</button>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">내 총자산</div>
            <div class="stat-value">${fmt(totalAsset, unit)}</div>
            <div class="stat-sub">현금 + 예적금 + 주식</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">보통예금 (사용 가능)</div>
            <div class="stat-value">${fmt(cash, unit)}</div>
            <div class="stat-sub">예적금 ${fmt(savings, unit)} · 주식 ${fmt(stockVal, unit)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">내 직업 (1인 1역)</div>
            <div class="stat-value" style="font-size:20px;">${job ? esc(job.title) : '미배정'}</div>
            <div class="stat-sub">${job ? '급여 ' + fmt(job.salary, unit) : '선생님께 배정 요청'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">내 신용점수</div>
            <div class="stat-value">${stu.creditScore || 700}점</div>
            <div class="stat-sub">성실한 납세와 저축으로 상승</div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">최근 급여명세서</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>지급일</th>
                  <th>직업</th>
                  <th class="text-right">세전 급여</th>
                  <th class="text-right">소득세 공제</th>
                  <th class="text-right">실수령액</th>
                </tr>
              </thead>
              <tbody>${slipRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">내 통장 거래 내역</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>일시</th>
                  <th>구분</th>
                  <th>내용</th>
                  <th class="text-right">금액</th>
                  <th class="text-right">잔액</th>
                </tr>
              </thead>
              <tbody>${txRows}</tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelector('#btn-p2p-send').onclick = function () {
        const friends = state.students.filter(function (s) { return s.id !== stu.id; });
        if (!friends.length) {
          ctx.toast('송금할 다른 학생이 없습니다.', 'error');
          return;
        }
        const options = friends.map(function (f) {
          return `<option value="${f.id}">${f.number}번 ${esc(f.name)}</option>`;
        }).join('');

        ctx.openModal('친구에게 송금하기', `
          <form id="modal-p2p-form">
            <p>내 잔액: <strong>${fmt(cash, unit)}</strong> (오늘 남은 송금 한도: ${fmt(engine.getP2PRemainingToday(stu.id), unit)})</p>
            <div class="form-group">
              <label>받는 친구</label>
              <select id="p2p-to" required>${options}</select>
            </div>
            <div class="form-group">
              <label>송금 금액 (${unit})</label>
              <input type="number" id="p2p-amt" min="1" max="${cash}" value="100" required />
            </div>
            <div class="form-group">
              <label>메모</label>
              <input type="text" id="p2p-memo" placeholder="예: 준비물 빌려준 값" />
            </div>
            <button type="submit" class="btn btn-primary btn-block">송금하기</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-p2p-form').onsubmit = function (e) {
            e.preventDefault();
            try {
              engine.transferP2P(
                stu.id,
                modalEl.querySelector('#p2p-to').value,
                Number(modalEl.querySelector('#p2p-amt').value),
                modalEl.querySelector('#p2p-memo').value.trim()
              );
              ctx.closeModal();
              ctx.toast('송금이 완료되었습니다.', 'success');
              ctx.refresh();
            } catch (err) { ctx.toast(err.message, 'error'); }
          };
        });
      };

      container.querySelector('#btn-change-pin').onclick = function () {
        ctx.openModal('내 PIN 번호 변경', `
          <form id="modal-pin-form">
            <div class="form-group">
              <label>새 PIN 번호 (4~6자리 숫자)</label>
              <input type="password" id="new-pin-val" minlength="4" maxlength="6" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block">변경하기</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-pin-form').onsubmit = function (e) {
            e.preventDefault();
            stu.pin = modalEl.querySelector('#new-pin-val').value.trim();
            engine.save();
            ctx.closeModal();
            ctx.toast('PIN 번호가 변경되었습니다.', 'success');
          };
        });
      };
    },

    renderBank: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const stu = engine.getStudent(ctx.session.studentId);
      const unit = state.classroom.currencyUnit;
      const cash = engine.getStudentBalance(stu.id);

      const activeProducts = state.savingsProducts.filter(function (p) { return p.active; });
      const productCards = activeProducts.map(function (p) {
        return `
          <div class="item-card">
            <div>
              <span class="badge badge-blue">${p.type === 'DEPOSIT' ? '정기예금' : '정기적금'}</span>
              <h4 style="margin:8px 0 4px;">${esc(p.name)}</h4>
              <div style="font-size:13px;color:var(--text-muted);">
                기간: <strong>${p.durationDays}일</strong> · 만기 이율: <strong class="text-plus">${p.interestRate}%</strong>
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
                가입 한도: ${fmt(p.minAmount)} ~ ${fmt(p.maxAmount, unit)}
              </div>
            </div>
            <button class="btn btn-primary btn-sm" data-join-sav="${p.id}">가입하기</button>
          </div>
        `;
      }).join('') || '<p class="text-muted">현재 가입 가능한 예·적금 상품이 없습니다.</p>';

      const mySubs = state.savingsSubscriptions.filter(function (s) { return s.studentId === stu.id; });
      const subRows = mySubs.map(function (sub) {
        const badge = sub.status === 'ACTIVE'
          ? '<span class="badge badge-blue">저축중</span>'
          : (sub.status === 'MATURED' ? '<span class="badge badge-green">만기수령</span>' : '<span class="badge badge-gray">중도해지</span>');
        return `
          <tr>
            <td><strong>${esc(sub.productName)}</strong></td>
            <td class="text-right">${fmt(sub.principal, unit)}</td>
            <td class="text-right text-plus">${fmt(sub.expectedPayout, unit)} (${sub.interestRate}%)</td>
            <td>${L.formatShortDate(sub.maturityDate)}</td>
            <td>${badge}</td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="5" class="text-center text-muted">가입한 예·적금 내역이 없습니다.</td></tr>';

      container.innerHTML = `
        <div class="page-header">
          <h2>학급 은행 · 예적금</h2>
          <div class="balance-pill">내 보통예금: ${fmt(cash, unit)}</div>
        </div>

        <div class="card">
          <h3 class="card-title">가입 가능한 예·적금 상품</h3>
          <div class="grid-3">${productCards}</div>
        </div>

        <div class="card">
          <h3 class="card-title">나의 예·적금 가입 내역</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>상품명</th>
                  <th class="text-right">원금</th>
                  <th class="text-right">만기 예상액</th>
                  <th>만기일</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>${subRows}</tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-join-sav]').forEach(function (btn) {
        btn.onclick = function () {
          const prod = state.savingsProducts.find(function (p) { return p.id === btn.getAttribute('data-join-sav'); });
          if (!prod) return;
          ctx.openModal(`${prod.name} 가입`, `
            <form id="modal-join-sav">
              <p>내 잔액: <strong>${fmt(cash, unit)}</strong> · 이율 <strong>${prod.interestRate}%</strong></p>
              <div class="form-group">
                <label>가입 금액 (${fmt(prod.minAmount)} ~ ${fmt(prod.maxAmount, unit)})</label>
                <input type="number" id="join-amt" min="${prod.minAmount}" max="${Math.min(prod.maxAmount, cash)}" value="${prod.minAmount}" required />
              </div>
              <p id="sim-preview" class="text-plus" style="font-size:13.5px;"></p>
              <button type="submit" class="btn btn-primary btn-block">가입 확정</button>
            </form>
          `, function (modalEl) {
            const amtInput = modalEl.querySelector('#join-amt');
            const preview = modalEl.querySelector('#sim-preview');
            function updateSim() {
              const v = Number(amtInput.value || 0);
              const exp = v + Math.round((v * prod.interestRate) / 100);
              preview.textContent = `만기 시 예상 수령액: ${fmt(exp, unit)}`;
            }
            amtInput.oninput = updateSim;
            updateSim();

            modalEl.querySelector('#modal-join-sav').onsubmit = function (e) {
              e.preventDefault();
              try {
                engine.subscribeSavings(stu.id, prod.id, Number(amtInput.value));
                ctx.closeModal();
                ctx.toast(`${prod.name}에 가입했습니다!`, 'success');
                ctx.refresh();
              } catch (err) { ctx.toast(err.message, 'error'); }
            };
          });
        };
      });
    },

    renderTax: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const stu = engine.getStudent(ctx.session.studentId);
      const unit = state.classroom.currencyUnit;

      const myInvoices = state.taxInvoices.filter(function (i) { return i.studentId === stu.id; });
      const invRows = myInvoices.map(function (inv) {
        const actionHtml = inv.status === 'UNPAID'
          ? `<button class="btn btn-primary btn-sm" data-pay-tax="${inv.id}">납부하기</button>`
          : `<span class="badge badge-green">납부완료</span>`;
        return `
          <tr>
            <td><strong>${esc(inv.title)}</strong></td>
            <td class="text-right">${fmt(inv.amount, unit)}</td>
            <td>${L.formatShortDate(inv.dueDate)}</td>
            <td class="text-right">${actionHtml}</td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="4" class="text-center text-muted">발행된 세금 고지서가 없습니다.</td></tr>';

      const treasuryTxs = state.transactions.filter(function (tx) {
        return tx.fromAccountId === state.treasury.accountId;
      }).slice(0, 10);

      const treasuryRows = treasuryTxs.map(function (tx) {
        return `
          <tr>
            <td>${L.formatShortDate(tx.createdAt)}</td>
            <td>${esc(tx.memo)}</td>
            <td class="text-right">${fmt(tx.amount, unit)}</td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="3" class="text-center text-muted">아직 국고 지출 내역이 없습니다.</td></tr>';

      container.innerHTML = `
        <div class="page-header">
          <h2>세금 납부 · 학급 국고</h2>
          <div class="balance-pill">현재 학급 국고: ${fmt(engine.getTreasuryBalance(), unit)}</div>
        </div>

        <div class="card">
          <h3 class="card-title">나의 세금 고지서</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>세목</th>
                  <th class="text-right">금액</th>
                  <th>납부 기한</th>
                  <th class="text-right">상태 / 납부</th>
                </tr>
              </thead>
              <tbody>${invRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">우리 반 세금 사용 내역 (국고 투명 공개)</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>지출일</th>
                  <th>사용 내역</th>
                  <th class="text-right">금액</th>
                </tr>
              </thead>
              <tbody>${treasuryRows}</tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-pay-tax]').forEach(function (btn) {
        btn.onclick = function () {
          try {
            engine.payTaxInvoice(btn.getAttribute('data-pay-tax'), stu.id);
            ctx.toast('세금을 성실히 납부했습니다! (+신용점수 10점)', 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      });
    },

    renderStore: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const stu = engine.getStudent(ctx.session.studentId);
      const unit = state.classroom.currencyUnit;
      const vatRate = Number(state.classroom.vatRate || 0);

      const itemsHtml = state.storeItems.filter(function (i) { return i.active; }).map(function (item) {
        const vat = Math.round((item.price * vatRate) / 100);
        const total = item.price + vat;
        return `
          <div class="item-card">
            <div>
              <div class="item-icon">${esc(item.icon || '🛍️')}</div>
              <h4 style="margin:6px 0 4px;">${esc(item.name)}</h4>
              <p class="text-muted" style="font-size:12.5px;margin:0 0 8px;">${esc(item.description)}</p>
              <div style="font-size:13.5px;">
                <strong>${fmt(total, unit)}</strong>
                <span class="text-muted" style="font-size:11.5px;">(원가 ${item.price} + 부가세 ${vat})</span>
              </div>
              <div class="text-muted" style="font-size:12px;margin-top:2px;">남은 재고: ${item.stock}개</div>
            </div>
            <button class="btn btn-primary btn-sm" data-buy-item="${item.id}" ${item.stock <= 0 ? 'disabled' : ''}>
              ${item.stock <= 0 ? '품절' : '구매하기'}
            </button>
          </div>
        `;
      }).join('') || '<p class="text-muted">판매 중인 상품이 없습니다.</p>';

      const myCoupons = state.coupons.filter(function (c) { return c.studentId === stu.id; });
      const couponsHtml = myCoupons.map(function (cpn) {
        let action = '';
        if (cpn.status === 'UNUSED') {
          action = `<button class="btn btn-success btn-sm" data-use-coupon="${cpn.id}">사용 요청</button>`;
        } else if (cpn.status === 'REQUESTED') {
          action = '<span class="badge badge-yellow">선생님 승인 대기</span>';
        } else {
          action = '<span class="badge badge-gray">사용 완료</span>';
        }
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);">
            <div>
              <strong>${esc(cpn.icon || '🎟️')} ${esc(cpn.itemName)}</strong>
              <div class="text-muted" style="font-size:12px;">구매일: ${L.formatShortDate(cpn.purchasedAt)}</div>
            </div>
            <div>${action}</div>
          </div>
        `;
      }).join('') || '<p class="text-muted">보유 중인 쿠폰이 없습니다.</p>';

      container.innerHTML = `
        <div class="page-header">
          <h2>학급 상점 · 내 쿠폰함</h2>
          <div class="balance-pill">내 잔액: ${fmt(engine.getStudentBalance(stu.id), unit)}</div>
        </div>

        <div class="card">
          <h3 class="card-title">학급 상점 (부가세 ${vatRate}% 별도)</h3>
          <div class="grid-3">${itemsHtml}</div>
        </div>

        <div class="card">
          <h3 class="card-title">내 쿠폰함</h3>
          ${couponsHtml}
        </div>
      `;

      container.querySelectorAll('[data-buy-item]').forEach(function (btn) {
        btn.onclick = function () {
          try {
            engine.buyStoreItem(stu.id, btn.getAttribute('data-buy-item'));
            ctx.toast('상품을 구매했습니다! 내 쿠폰함을 확인하세요.', 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      });

      container.querySelectorAll('[data-use-coupon]').forEach(function (btn) {
        btn.onclick = function () {
          try {
            engine.requestUseCoupon(btn.getAttribute('data-use-coupon'), stu.id);
            ctx.toast('선생님께 쿠폰 사용을 요청했습니다.', 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      });
    },

    renderStocks: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const stu = engine.getStudent(ctx.session.studentId);
      const unit = state.classroom.currencyUnit;

      const stockCards = state.stocks.map(function (stk) {
        const diff = stk.currentPrice - stk.previousPrice;
        const pct = stk.previousPrice ? ((diff / stk.previousPrice) * 100).toFixed(1) : '0.0';
        const diffCls = diff > 0 ? 'text-plus' : (diff < 0 ? 'text-minus' : 'text-muted');
        const sign = diff > 0 ? '+' : '';
        const holding = state.stockHoldings.find(function (h) { return h.studentId === stu.id && h.stockId === stk.id; });
        const qty = holding ? holding.quantity : 0;
        const avg = holding ? holding.avgBuyPrice : 0;
        const pnl = qty > 0 ? (stk.currentPrice - avg) * qty : 0;

        return `
          <div class="item-card">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="badge badge-gray">${esc(stk.symbol)}</span>
                <span class="${diffCls}" style="font-size:13px;">${sign}${diff} (${sign}${pct}%)</span>
              </div>
              <h4 style="margin:8px 0 4px;">${esc(stk.name)}</h4>
              <p class="text-muted" style="font-size:12.5px;margin:0 0 8px;">${esc(stk.description)}</p>
              <div style="font-size:18px;font-weight:800;">${fmt(stk.currentPrice, unit)}</div>
              <div style="font-size:12.5px;margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);">
                보유: <strong>${qty}주</strong> ${qty > 0 ? `(평가손익 <span class="${pnl >= 0 ? 'text-plus' : 'text-minus'}">${pnl >= 0 ? '+' : ''}${fmt(pnl, unit)}</span>)` : ''}
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-primary btn-sm" style="flex:1;" data-trade-buy="${stk.id}">매수</button>
              <button class="btn btn-outline btn-sm" style="flex:1;" data-trade-sell="${stk.id}" ${qty <= 0 ? 'disabled' : ''}>매도</button>
            </div>
          </div>
        `;
      }).join('') || '<p class="text-muted">상장된 종목이 없습니다.</p>';

      const newsHtml = state.stockNews.slice(0, 5).map(function (n) {
        return `
          <div style="padding:10px 0;border-bottom:1px solid var(--border);">
            <div style="font-weight:700;font-size:14px;">${esc(n.title)}</div>
            <div class="text-muted" style="font-size:12.5px;margin-top:2px;">${esc(n.content)}</div>
            <div class="text-muted" style="font-size:11.5px;margin-top:4px;">${L.formatDate(n.createdAt)}</div>
          </div>
        `;
      }).join('') || '<p class="text-muted">등록된 학급 경제 뉴스가 없습니다.</p>';

      container.innerHTML = `
        <div class="page-header">
          <h2>학급 모의 투자</h2>
          <div class="balance-pill">내 잔액: ${fmt(engine.getStudentBalance(stu.id), unit)}</div>
        </div>

        <div class="card">
          <h3 class="card-title">상장 종목 시세 및 내 보유 현황</h3>
          <div class="grid-3">${stockCards}</div>
        </div>

        <div class="card">
          <h3 class="card-title">📰 학급 경제 뉴스 & 공시</h3>
          ${newsHtml}
        </div>
      `;

      function openTradeModal(stockId, side) {
        const stk = state.stocks.find(function (s) { return s.id === stockId; });
        if (!stk) return;
        const holding = state.stockHoldings.find(function (h) { return h.studentId === stu.id && h.stockId === stk.id; });
        const maxSell = holding ? holding.quantity : 0;
        const cash = engine.getStudentBalance(stu.id);
        const maxBuy = Math.floor(cash / stk.currentPrice);

        ctx.openModal(`${stk.name} ${side === 'BUY' ? '매수' : '매도'}`, `
          <form id="modal-trade-form">
            <p>현재가: <strong>${fmt(stk.currentPrice, unit)}</strong> · ${side === 'BUY' ? `최대 매수 가능: ${maxBuy}주` : `보유 수량: ${maxSell}주`}</p>
            <div class="form-group">
              <label>주문 수량 (주)</label>
              <input type="number" id="trade-qty" min="1" max="${side === 'BUY' ? Math.max(1, maxBuy) : maxSell}" value="1" required />
            </div>
            <p id="trade-total-preview" style="font-weight:700;"></p>
            <button type="submit" class="btn btn-primary btn-block">${side === 'BUY' ? '매수 주문 실행' : '매도 주문 실행'}</button>
          </form>
        `, function (modalEl) {
          const qtyEl = modalEl.querySelector('#trade-qty');
          const prevEl = modalEl.querySelector('#trade-total-preview');
          function updatePreview() {
            const q = Number(qtyEl.value || 0);
            prevEl.textContent = `총 주문 금액: ${fmt(q * stk.currentPrice, unit)}`;
          }
          qtyEl.oninput = updatePreview;
          updatePreview();

          modalEl.querySelector('#modal-trade-form').onsubmit = function (e) {
            e.preventDefault();
            try {
              engine.tradeStock(stu.id, stk.id, side, Number(qtyEl.value));
              ctx.closeModal();
              ctx.toast(`${stk.name} ${side === 'BUY' ? '매수' : '매도'} 완료!`, 'success');
              ctx.refresh();
            } catch (err) { ctx.toast(err.message, 'error'); }
          };
        });
      }

      container.querySelectorAll('[data-trade-buy]').forEach(function (btn) {
        btn.onclick = function () { openTradeModal(btn.getAttribute('data-trade-buy'), 'BUY'); };
      });
      container.querySelectorAll('[data-trade-sell]').forEach(function (btn) {
        btn.onclick = function () { openTradeModal(btn.getAttribute('data-trade-sell'), 'SELL'); };
      });
    },

    openDraftModal: function (ctx, groupId, draftId) {
      const engine = ctx.engine;
      const stuId = ctx.session.studentId;
      const grp = engine.getGroup(groupId);
      if (!grp) return;
      const draft = (grp.drafts || []).find(function (d) { return d.id === draftId; });
      let savedTitle = draft ? draft.title : '';
      let savedContent = draft ? draft.content : '';
      let titleEl;
      let contentEl;

      ctx.openModal(draft ? '원고 고치기' : '새 원고 쓰기', `
        <form id="modal-draft-form">
          <div class="form-group">
            <label for="draft-title">제목</label>
            <input type="text" id="draft-title" maxlength="50" placeholder="예: 우리 모둠 경제 신문 기사" required />
          </div>
          <div class="form-group">
            <label for="draft-content">내용</label>
            <textarea id="draft-content" rows="14" maxlength="10000" style="line-height:1.8;resize:vertical;" placeholder="여기에 원고를 써 보세요."></textarea>
            <div id="draft-count" class="text-muted text-right" style="font-size:12px;margin-top:4px;"></div>
          </div>
          <div style="display:flex;gap:8px;">
            ${draft && draft.authorId === stuId ? '<button type="button" class="btn btn-danger" id="btn-draft-delete">삭제</button>' : ''}
            <button type="submit" class="btn btn-primary" style="flex:1;">저장하기</button>
          </div>
        </form>
      `, function (modalEl) {
        titleEl = modalEl.querySelector('#draft-title');
        contentEl = modalEl.querySelector('#draft-content');
        titleEl.value = savedTitle;
        contentEl.value = savedContent;

        function updateCount() {
          const text = contentEl.value;
          modalEl.querySelector('#draft-count').textContent =
            `공백 포함 ${fmt(text.length)}자 · 공백 제외 ${fmt(text.replace(/\s/g, '').length)}자`;
        }
        contentEl.oninput = updateCount;
        updateCount();

        modalEl.querySelector('#modal-draft-form').onsubmit = function (e) {
          e.preventDefault();
          try {
            engine.saveGroupDraft(groupId, draft ? draft.id : null, stuId, titleEl.value, contentEl.value);
            ctx.closeModal();
            ctx.toast('원고를 저장했습니다.', 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };

        const delBtn = modalEl.querySelector('#btn-draft-delete');
        if (delBtn) delBtn.onclick = function () {
          if (!confirm('이 원고를 삭제할까요? 되돌릴 수 없습니다.')) return;
          try {
            engine.deleteGroupDraft(groupId, draft.id, stuId);
            ctx.closeModal();
            ctx.toast('원고를 삭제했습니다.', 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      }, function () {
        return titleEl.value !== savedTitle || contentEl.value !== savedContent;
      });
    },

    renderGroups: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const stu = engine.getStudent(ctx.session.studentId);
      const unit = state.classroom.currencyUnit;
      const cash = engine.getStudentBalance(stu.id);

      const myGroups = (state.groups || []).filter(function (g) {
        return g.memberIds && g.memberIds.indexOf(stu.id) !== -1;
      });

      const cardsHtml = myGroups.map(function (g) {
        const bal = engine.getGroupBalance(g.id);
        const membersHtml = g.memberIds.map(function (sid) {
          const m = engine.getStudent(sid);
          if (!m) return '';
          const leaderBadge = m.id === g.leaderId ? '👑 ' : '';
          return `<span class="badge badge-green" style="margin-right:4px;">${leaderBadge}${m.number}번 ${esc(m.name)}</span>`;
        }).join('');

        const notesHtml = (g.notes || []).slice(0, 8).map(function (n) {
          return `
            <div style="padding:8px 10px;background:var(--surface-alt);border-radius:8px;margin-bottom:6px;font-size:13px;">
              <div><strong>${esc(n.authorName)}</strong> <span class="text-muted" style="font-size:11.5px;">${L.formatDate(n.createdAt)}</span></div>
              <div style="margin-top:2px;">${esc(n.content)}</div>
            </div>
          `;
        }).join('') || '<p class="text-muted" style="font-size:13px;">아직 모둠원들이 남긴 글이 없습니다.</p>';

        const draftsHtml = (g.drafts || []).map(function (d) {
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
              <div style="min-width:0;">
                <strong style="overflow-wrap:anywhere;">${esc(d.title)}</strong>
                <div class="text-muted" style="font-size:12px;">${fmt(d.content.length)}자 · 마지막 수정 ${esc(d.updatedBy)} ${L.formatDate(d.updatedAt)}</div>
              </div>
              <button class="btn btn-outline btn-sm" style="flex-shrink:0;" data-open-draft="${d.id}" data-grp-id="${g.id}">열기</button>
            </div>
          `;
        }).join('') || '<p class="text-muted" style="font-size:13px;">아직 작성한 원고가 없습니다.</p>';

        const grpTxs = state.transactions.filter(function (tx) {
          return tx.fromAccountId === g.accountId || tx.toAccountId === g.accountId;
        }).slice(0, 5);

        const txHtml = grpTxs.map(function (tx) {
          const incoming = tx.toAccountId === g.accountId;
          return `
            <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:4px 0;border-bottom:1px dashed var(--border);">
              <span>${esc(tx.memo)}</span>
              <strong class="${incoming ? 'text-plus' : 'text-minus'}">${incoming ? '+' : '-'}${fmt(tx.amount, unit)}</strong>
            </div>
          `;
        }).join('') || '<p class="text-muted" style="font-size:12.5px;">공동 통장 내역이 없습니다.</p>';

        return `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
              <div>
                <h3 style="margin:0 0 4px;">🏕️ ${esc(g.name)}</h3>
                <div class="text-muted" style="font-size:13px;">${esc(g.description)}</div>
              </div>
              <div style="text-align:right;">
                <div class="balance-pill">모둠 공동 포인트: ${fmt(bal, unit)}</div>
              </div>
            </div>

            <div style="margin-bottom:14px;">${membersHtml}</div>

            <div class="grid-2">
              <div>
                <h4 style="margin:0 0 8px;font-size:14px;">💬 모둠 활동 보드</h4>
                <form class="grp-note-form" data-grp-id="${g.id}" style="display:flex;gap:6px;margin-bottom:10px;">
                  <input type="text" class="grp-note-input" placeholder="모둠 아이디어·활동 기록 남기기..." style="flex:1;padding:7px 10px;border:1px solid var(--border);border-radius:8px;font-size:13px;" required />
                  <button type="submit" class="btn btn-primary btn-sm">남기기</button>
                </form>
                <div style="max-height:200px;overflow-y:auto;">${notesHtml}</div>
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <h4 style="margin:0;font-size:14px;">📒 모둠 공동 통장 내역</h4>
                  <button class="btn btn-outline btn-sm" data-contrib-grp="${g.id}">모둠 통장에 모으기</button>
                </div>
                ${txHtml}
              </div>
            </div>

            <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <h4 style="margin:0;font-size:14px;">📝 모둠 원고</h4>
                <button class="btn btn-primary btn-sm" data-new-draft="${g.id}">+ 새 원고 쓰기</button>
              </div>
              ${draftsHtml}
            </div>
          </div>
        `;
      }).join('') || `
        <div class="card">
          <p class="text-muted">아직 배정된 모둠 활동방이 없습니다. 선생님께 모둠 배정을 요청하세요!</p>
        </div>
      `;

      container.innerHTML = `
        <div class="page-header">
          <h2>우리 모둠 활동방</h2>
          <div class="balance-pill">내 잔액: ${fmt(cash, unit)}</div>
        </div>
        ${cardsHtml}
      `;

      container.querySelectorAll('[data-new-draft]').forEach(function (btn) {
        btn.onclick = function () { StudentModule.openDraftModal(ctx, btn.getAttribute('data-new-draft'), null); };
      });
      container.querySelectorAll('[data-open-draft]').forEach(function (btn) {
        btn.onclick = function () {
          StudentModule.openDraftModal(ctx, btn.getAttribute('data-grp-id'), btn.getAttribute('data-open-draft'));
        };
      });

      container.querySelectorAll('.grp-note-form').forEach(function (form) {
        form.onsubmit = function (e) {
          e.preventDefault();
          const gid = form.getAttribute('data-grp-id');
          const txt = form.querySelector('.grp-note-input').value.trim();
          try {
            engine.postGroupNote(gid, `${stu.number}번 ${stu.name}`, txt);
            ctx.toast('모둠 보드에 글을 남겼습니다.', 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      });

      container.querySelectorAll('[data-contrib-grp]').forEach(function (btn) {
        btn.onclick = function () {
          const grp = engine.getGroup(btn.getAttribute('data-contrib-grp'));
          if (!grp) return;
          ctx.openModal(`${grp.name}에 포인트 모으기`, `
            <form id="modal-contrib-form">
              <p>내 잔액: <strong>${fmt(cash, unit)}</strong></p>
              <div class="form-group">
                <label>출자할 포인트 (${unit})</label>
                <input type="number" id="contrib-amt" min="1" max="${cash}" value="100" required />
              </div>
              <div class="form-group">
                <label>메모</label>
                <input type="text" id="contrib-memo" placeholder="예: 모둠 프로젝트 자금" />
              </div>
              <button type="submit" class="btn btn-primary btn-block">모둠 통장으로 보내기</button>
            </form>
          `, function (modalEl) {
            modalEl.querySelector('#modal-contrib-form').onsubmit = function (e) {
              e.preventDefault();
              try {
                engine.contributeToGroup(
                  stu.id,
                  grp.id,
                  Number(modalEl.querySelector('#contrib-amt').value),
                  modalEl.querySelector('#contrib-memo').value.trim()
                );
                ctx.closeModal();
                ctx.toast('모둠 통장에 포인트를 모았습니다!', 'success');
                ctx.refresh();
              } catch (err) { ctx.toast(err.message, 'error'); }
            };
          });
        };
      });
    }
  };

  global.StudentModule = StudentModule;
})(window);
