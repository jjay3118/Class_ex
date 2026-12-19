/**
 * 교사 모드 (중앙은행 / 관리자) 화면 및 액션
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

  const TeacherModule = {
    navItems: [
      { id: 'dashboard', label: '📊 대시보드' },
      { id: 'students', label: '👩‍🎓 학생 · 급여' },
      { id: 'groups', label: '🏕️ 모둠 활동방' },
      { id: 'bank', label: '🏛️ 은행 · 세금' },
      { id: 'market', label: '🛍️ 상점 · 투자' },
      { id: 'settings', label: '⚙️ 학급 설정' }
    ],

    render: function (tabId, ctx) {
      const container = ctx.mainEl;
      switch (tabId) {
        case 'dashboard':
          this.renderDashboard(container, ctx);
          break;
        case 'students':
          this.renderStudents(container, ctx);
          break;
        case 'groups':
          this.renderGroups(container, ctx);
          break;
        case 'bank':
          this.renderBankAndTax(container, ctx);
          break;
        case 'market':
          this.renderMarketAndStocks(container, ctx);
          break;
        case 'settings':
          this.renderSettings(container, ctx);
          break;
        default:
          this.renderDashboard(container, ctx);
      }
    },

    renderDashboard: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const unit = state.classroom.currencyUnit;
      const supply = engine.getTotalMoneySupply();
      const unpaidTaxes = state.taxInvoices.filter(function (t) { return t.status === 'UNPAID'; });
      const pendingCoupons = state.coupons.filter(function (c) { return c.status === 'REQUESTED'; });

      const studentAssets = state.students.map(function (s) {
        const cash = engine.getStudentBalance(s.id);
        const sav = engine.getStudentSavingsTotal(s.id);
        const stk = engine.getStudentStockValue(s.id);
        return { student: s, total: cash + sav + stk, cash: cash, sav: sav, stk: stk };
      }).sort(function (a, b) { return b.total - a.total; });

      const maxAsset = studentAssets.length ? Math.max(1, studentAssets[0].total) : 1;

      const assetBarsHtml = studentAssets.map(function (item) {
        const pct = Math.round((item.total / maxAsset) * 100);
        return `
          <div class="bar-row">
            <div class="bar-label">${item.student.number}번 ${esc(item.student.name)}</div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
            <div style="width:95px;text-align:right;font-weight:700;">${fmt(item.total, unit)}</div>
          </div>
        `;
      }).join('') || '<p class="text-muted">등록된 학생이 없습니다.</p>';

      const recentTxHtml = state.transactions.slice(0, 10).map(function (tx) {
        return `
          <tr>
            <td>${L.formatDate(tx.createdAt)}</td>
            <td><span class="badge badge-blue">${esc(tx.type)}</span></td>
            <td>${esc(tx.memo)}</td>
            <td class="text-right"><strong>${fmt(tx.amount, unit)}</strong></td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="4" class="text-center text-muted">거래 내역이 없습니다.</td></tr>';

      const pendingCouponHtml = pendingCoupons.map(function (cpn) {
        const stu = engine.getStudent(cpn.studentId);
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
            <div>
              <strong>${esc(cpn.icon || '🎟️')} ${esc(cpn.itemName)}</strong>
              <div class="text-muted" style="font-size:12px;">${stu ? stu.number + '번 ' + esc(stu.name) : ''}</div>
            </div>
            <button class="btn btn-success btn-sm" data-approve-coupon="${cpn.id}">사용 승인</button>
          </div>
        `;
      }).join('') || '<p class="text-muted">사용 요청 중인 쿠폰이 없습니다.</p>';

      container.innerHTML = `
        <div class="page-header">
          <h2>중앙은행 대시보드</h2>
          <div class="page-actions">
            <button class="btn btn-primary" id="dash-go-payroll">💸 일괄 급여 지급</button>
            <button class="btn btn-outline" id="dash-reward-btn">🎁 상금/벌금 입력</button>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">학급 총 통화량</div>
            <div class="stat-value">${fmt(supply.total, unit)}</div>
            <div class="stat-sub">현금 ${fmt(supply.checking)} + 예적금 ${fmt(supply.savings)} + 모둠 ${fmt(supply.groups)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">학급 국고 (세수 잔액)</div>
            <div class="stat-value">${fmt(supply.treasury, unit)}</div>
            <div class="stat-sub">소득세 ${state.classroom.incomeTaxRate}% · 부가세 ${state.classroom.vatRate}%</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">미납 세금 고지서</div>
            <div class="stat-value">${unpaidTaxes.length}건</div>
            <div class="stat-sub">학생 자진 납부 대기</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">쿠폰 사용 요청</div>
            <div class="stat-value">${pendingCoupons.length}건</div>
            <div class="stat-sub">교사 승인 대기 중</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">학생별 총자산 현황</h3>
            ${assetBarsHtml}
          </div>
          <div class="card">
            <h3 class="card-title">쿠폰 사용 승인 대기</h3>
            ${pendingCouponHtml}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">최근 원장(Ledger) 거래 내역</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>일시</th>
                  <th>유형</th>
                  <th>내용</th>
                  <th class="text-right">금액</th>
                </tr>
              </thead>
              <tbody>${recentTxHtml}</tbody>
            </table>
          </div>
        </div>
      `;

      const goPayroll = container.querySelector('#dash-go-payroll');
      if (goPayroll) goPayroll.onclick = function () { ctx.navigate('students'); };

      const rewardBtn = container.querySelector('#dash-reward-btn');
      if (rewardBtn) rewardBtn.onclick = function () { TeacherModule.openRewardFineModal(ctx); };

      container.querySelectorAll('[data-approve-coupon]').forEach(function (btn) {
        btn.onclick = function () {
          try {
            engine.approveCoupon(btn.getAttribute('data-approve-coupon'));
            ctx.toast('쿠폰 사용을 승인했습니다.', 'success');
            ctx.refresh();
          } catch (e) {
            ctx.toast(e.message, 'error');
          }
        };
      });
    },

    renderStudents: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const unit = state.classroom.currencyUnit;

      const jobsOptions = function (selectedId) {
        return '<option value="">직업 없음</option>' + state.jobs.map(function (j) {
          return `<option value="${j.id}" ${j.id === selectedId ? 'selected' : ''}>${esc(j.title)} (${fmt(j.salary, unit)})</option>`;
        }).join('');
      };

      const studentRows = state.students.slice().sort(function (a, b) { return a.number - b.number; }).map(function (s) {
        const bal = engine.getStudentBalance(s.id);
        return `
          <tr>
            <td><input type="checkbox" class="payroll-check" value="${s.id}" checked /></td>
            <td><strong>${s.number}번</strong></td>
            <td>${esc(s.name)}</td>
            <td>
              <select class="stu-job-select" data-stu-id="${s.id}" style="padding:5px 8px;border:1px solid var(--border);border-radius:6px;">
                ${jobsOptions(s.jobId)}
              </select>
            </td>
            <td class="text-right"><strong>${fmt(bal, unit)}</strong></td>
            <td class="text-center"><span class="badge badge-green">${s.creditScore || 700}점</span></td>
            <td class="text-right">
              <button class="btn btn-outline btn-sm" data-reward-stu="${s.id}">상금/벌금</button>
              <button class="btn btn-outline btn-sm" data-reset-pin="${s.id}">PIN초기화</button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="7" class="text-center text-muted">학생을 등록해 주세요.</td></tr>';

      const jobRows = state.jobs.map(function (j) {
        return `
          <tr>
            <td><strong>${esc(j.title)}</strong></td>
            <td>${esc(j.description)}</td>
            <td class="text-right">${fmt(j.salary, unit)}</td>
            <td>${j.cycle === 'monthly' ? '월급' : '주급'}</td>
            <td class="text-right">
              <button class="btn btn-danger btn-sm" data-del-job="${j.id}">삭제</button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="5" class="text-center text-muted">등록된 직업이 없습니다.</td></tr>';

      container.innerHTML = `
        <div class="page-header">
          <h2>학생 및 1인 1역 급여 관리</h2>
          <div class="page-actions">
            <button class="btn btn-outline" id="btn-add-student">+ 학생 추가</button>
            <button class="btn btn-outline" id="btn-bulk-student">📊 엑셀 · 명단 등록</button>
            <button class="btn btn-primary" id="btn-run-payroll">💸 선택 학생 급여 지급</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">학생 명단 및 급여 대상</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:36px;"><input type="checkbox" id="payroll-check-all" checked /></th>
                  <th>번호</th>
                  <th>이름</th>
                  <th>1인 1역 (직업)</th>
                  <th class="text-right">보통예금 잔액</th>
                  <th class="text-center">신용점수</th>
                  <th class="text-right">관리</th>
                </tr>
              </thead>
              <tbody>${studentRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">
            <span>1인 1역 직업 목록</span>
            <button class="btn btn-outline btn-sm" id="btn-add-job">+ 직업 추가</button>
          </h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>직업명</th>
                  <th>역할 설명</th>
                  <th class="text-right">기본 급여</th>
                  <th>지급 주기</th>
                  <th class="text-right">삭제</th>
                </tr>
              </thead>
              <tbody>${jobRows}</tbody>
            </table>
          </div>
        </div>
      `;

      const checkAll = container.querySelector('#payroll-check-all');
      if (checkAll) {
        checkAll.onchange = function () {
          container.querySelectorAll('.payroll-check').forEach(function (cb) {
            cb.checked = checkAll.checked;
          });
        };
      }

      container.querySelectorAll('.stu-job-select').forEach(function (sel) {
        sel.onchange = function () {
          const stu = engine.getStudent(sel.getAttribute('data-stu-id'));
          if (stu) {
            stu.jobId = sel.value || null;
            engine.save();
            ctx.toast(`${stu.name} 학생의 직업이 변경되었습니다.`, 'success');
          }
        };
      });

      container.querySelector('#btn-run-payroll').onclick = function () {
        const selectedIds = Array.from(container.querySelectorAll('.payroll-check:checked')).map(function (cb) {
          return cb.value;
        });
        if (!selectedIds.length) {
          ctx.toast('급여를 지급할 학생을 선택하세요.', 'error');
          return;
        }
        ctx.openModal('일괄 급여 지급', `
          <form id="modal-payroll-form">
            <p>선택된 <strong>${selectedIds.length}명</strong>에게 1인 1역 급여를 지급합니다. (소득세 ${state.classroom.incomeTaxRate}% 자동 원천징수)</p>
            <div class="form-group">
              <label>급여 명세 메모</label>
              <input type="text" id="payroll-memo" value="정기 1인 1역 급여" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block">급여 지급 실행</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-payroll-form').onsubmit = function (e) {
            e.preventDefault();
            const memo = modalEl.querySelector('#payroll-memo').value.trim();
            const paid = engine.getAlreadyPaidStudents(selectedIds);
            if (paid.length) {
              const names = paid.map(function (s) { return `${s.number}번 ${s.name}`; }).join(', ');
              if (!confirm(`이번 주(월급은 이번 달)에 이미 급여를 받은 학생이 ${paid.length}명 있습니다.\n${names}\n\n그래도 한 번 더 지급할까요?`)) return;
            }
            const slips = engine.runBatchPayroll(selectedIds, memo);
            ctx.closeModal();
            ctx.toast(`${slips.length}명에게 급여를 지급했습니다.`, 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelector('#btn-add-student').onclick = function () {
        ctx.openModal('학생 추가', `
          <form id="modal-add-stu">
            <div class="form-row">
              <div class="form-group">
                <label>번호</label>
                <input type="number" id="new-stu-num" min="1" value="${state.students.length + 1}" required />
              </div>
              <div class="form-group">
                <label>이름</label>
                <input type="text" id="new-stu-name" placeholder="홍길동" required />
              </div>
            </div>
            <div class="form-group">
              <label>초기 PIN (기본 1234)</label>
              <input type="text" id="new-stu-pin" value="1234" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block">등록하기</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-add-stu').onsubmit = function (e) {
            e.preventDefault();
            const num = Number(modalEl.querySelector('#new-stu-num').value);
            const name = modalEl.querySelector('#new-stu-name').value.trim();
            const pin = modalEl.querySelector('#new-stu-pin').value.trim() || '1234';
            const stuId = L.generateId('stu');
            const accId = 'acc_' + stuId;
            state.students.push({
              id: stuId,
              number: num,
              name: name,
              pin: pin,
              jobId: null,
              accountId: accId,
              creditScore: 700,
              createdAt: new Date().toISOString()
            });
            state.accounts[accId] = { id: accId, ownerId: stuId, type: 'CHECKING', balance: 0 };
            if (state.classroom.initialCapital > 0) {
              engine.mintToStudent(stuId, state.classroom.initialCapital, L.TX_TYPES.INIT, '초기 자본금');
            } else {
              engine.save();
            }
            ctx.closeModal();
            ctx.toast(`${name} 학생이 등록되었습니다.`, 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelector('#btn-bulk-student').onclick = function () {
        ctx.openModal('엑셀 · 학생 명단 일괄 등록', `
          <form id="modal-bulk-stu">
            <div style="background:var(--primary-soft);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;font-size:13px;">
              <strong>방법 1. 엑셀 파일 업로드 (.xlsx, .xls, .csv)</strong>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  📂 엑셀/CSV 파일 선택
                  <input type="file" id="excel-stu-file" accept=".xlsx,.xls,.csv,.txt" class="hidden" />
                </label>
                <button type="button" class="btn btn-outline btn-sm" id="btn-download-stu-tpl">📥 엑셀 양식(.csv) 받기</button>
              </div>
              <div id="excel-file-status" class="text-muted" style="font-size:12px;margin-top:6px;">
                첫 번째 열에 <strong>번호</strong>, 두 번째 열에 <strong>이름</strong>(또는 이름만 1열)을 넣은 파일을 선택하세요.
              </div>
            </div>

            <div class="form-group">
              <label>방법 2. 엑셀에서 복사해 붙여넣기 (<code>번호[탭]이름</code> 또는 <code>이름</code>만 한 줄씩)</label>
              <textarea id="bulk-stu-text" rows="7" placeholder="엑셀에서 번호·이름 칸을 드래그해 복사(Ctrl+C) 후 여기에 붙여넣기(Ctrl+V) 하세요.&#10;예시:&#10;1	김민준&#10;2	이서연&#10;또는 이름만:&#10;홍길동&#10;김영희"></textarea>
            </div>

            <div id="bulk-preview-info" class="text-muted" style="font-size:12.5px;margin-bottom:12px;"></div>

            <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:14px;cursor:pointer;">
              <input type="checkbox" id="bulk-replace-mode" />
              <span>기존 학생 명단을 비우고 새로 등록하기 (초기화 후 등록)</span>
            </label>

            <button type="submit" class="btn btn-primary btn-block">일괄 등록 실행</button>
          </form>
        `, function (modalEl) {
          const textArea = modalEl.querySelector('#bulk-stu-text');
          const fileInput = modalEl.querySelector('#excel-stu-file');
          const fileStatus = modalEl.querySelector('#excel-file-status');
          const previewInfo = modalEl.querySelector('#bulk-preview-info');

          function parseBulkLines(rawText) {
            const lines = String(rawText || '')
              .split(/\r?\n/)
              .map(function (l) { return l.trim(); })
              .filter(Boolean);

            let nextAutoNum = state.students.reduce(function (m, s) {
              return Math.max(m, Number(s.number) || 0);
            }, 0) + 1;
            if (modalEl.querySelector('#bulk-replace-mode').checked) {
              nextAutoNum = 1;
            }

            const parsed = [];
            lines.forEach(function (line, idx) {
              const cols = line.includes('\t')
                ? line.split('\t')
                : line.split(',');
              const c0 = (cols[0] || '').trim().replace(/^["']|["']$/g, '');
              const c1 = (cols[1] || '').trim().replace(/^["']|["']$/g, '');
              const c2 = (cols[2] || '').trim().replace(/^["']|["']$/g, '');

              // 헤더 행 자동 건너뛰기
              if (idx === 0 && (/^(번호|no\.?|num)$/i.test(c0) || /^(이름|성명|name)$/i.test(c0) || /^(이름|성명|name)$/i.test(c1))) {
                return;
              }

              let num = 0;
              let name = '';
              let pin = '1234';

              if (c1) {
                const n = Number(c0.replace(/번$/, ''));
                if (!isNaN(n) && n > 0) {
                  num = n;
                  name = c1;
                  if (c2) pin = c2;
                } else {
                  num = nextAutoNum++;
                  name = c0;
                }
              } else if (c0) {
                num = nextAutoNum++;
                name = c0;
              }

              if (name) {
                parsed.push({ number: num, name: name, pin: pin });
              }
            });
            return parsed;
          }

          function updatePreview() {
            const items = parseBulkLines(textArea.value);
            if (!items.length) {
              previewInfo.textContent = '';
              return;
            }
            const sample = items.slice(0, 4).map(function (i) { return `${i.number}번 ${i.name}`; }).join(', ');
            previewInfo.innerHTML = `인식된 학생: <strong style="color:var(--primary);">${items.length}명</strong> (${esc(sample)}${items.length > 4 ? ' 외 ' + (items.length - 4) + '명' : ''})`;
          }

          textArea.addEventListener('input', updatePreview);
          modalEl.querySelector('#bulk-replace-mode').addEventListener('change', updatePreview);

          modalEl.querySelector('#btn-download-stu-tpl').onclick = function () {
            const csv = '\uFEFF번호,이름,초기PIN\n1,김철수,1234\n2,이영희,1234\n3,박민수,1234\n';
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = '학생명단_양식.csv';
            a.click();
            URL.revokeObjectURL(url);
          };

          fileInput.onchange = function (e) {
            const file = e.target.files[0];
            if (!file) return;
            const ext = file.name.split('.').pop().toLowerCase();

            if (ext === 'xlsx' || ext === 'xls') {
              if (!global.XLSX) {
                ctx.toast('오프라인 환경에서는 .csv 파일 또는 엑셀 복사-붙여넣기를 이용해 주세요.', 'error');
                return;
              }
              const reader = new FileReader();
              reader.onload = function (ev) {
                try {
                  const wb = global.XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
                  const firstSheet = wb.Sheets[wb.SheetNames[0]];
                  const rows = global.XLSX.utils.sheet_to_json(firstSheet, { header: 1, blankrows: false });
                  textArea.value = rows.map(function (r) {
                    return r.slice(0, 3).map(function (cell) { return String(cell == null ? '' : cell).trim(); }).join('\t');
                  }).join('\n');
                  fileStatus.textContent = `불러온 파일: ${file.name} (${rows.length}행)`;
                  updatePreview();
                } catch (err) {
                  ctx.toast('엑셀 파일을 읽는 중 오류가 발생했습니다.', 'error');
                }
              };
              reader.readAsArrayBuffer(file);
            } else {
              // CSV / TXT: UTF-8 및 한국어 엑셀 EUC-KR 자동 디코딩
              const reader = new FileReader();
              reader.onload = function (ev) {
                const buf = new Uint8Array(ev.target.result);
                let text = new TextDecoder('utf-8').decode(buf);
                if (text.indexOf('\uFFFD') !== -1) {
                  try {
                    text = new TextDecoder('euc-kr').decode(buf);
                  } catch (ignore) {}
                }
                textArea.value = text.replace(/^\uFEFF/, '');
                fileStatus.textContent = `불러온 파일: ${file.name}`;
                updatePreview();
              };
              reader.readAsArrayBuffer(file);
            }
          };

          modalEl.querySelector('#modal-bulk-stu').onsubmit = function (e) {
            e.preventDefault();
            const items = parseBulkLines(textArea.value);
            if (!items.length) {
              ctx.toast('등록할 학생 명단을 입력하거나 엑셀 파일을 선택해 주세요.', 'error');
              return;
            }

            if (modalEl.querySelector('#bulk-replace-mode').checked) {
              if (!confirm(`기존 학생 ${state.students.length}명과 이 학생들의 잔액, 예적금, 고지서, 쿠폰, 주식, 모둠방이 모두 삭제됩니다.\n되돌릴 수 없으니 먼저 JSON 백업을 받아 두세요.\n\n계속할까요?`)) return;
              engine.resetRoster();
            }

            items.forEach(function (item) {
              const stuId = L.generateId('stu');
              const accId = 'acc_' + stuId;
              state.students.push({
                id: stuId,
                number: item.number,
                name: item.name,
                pin: item.pin || '1234',
                jobId: null,
                accountId: accId,
                creditScore: 700,
                createdAt: new Date().toISOString()
              });
              state.accounts[accId] = { id: accId, ownerId: stuId, type: 'CHECKING', balance: 0 };
              if (state.classroom.initialCapital > 0) {
                engine.mintToStudent(stuId, state.classroom.initialCapital, L.TX_TYPES.INIT, '초기 자본금');
              }
            });
            engine.save();
            ctx.closeModal();
            ctx.toast(`${items.length}명의 학생을 일괄 등록했습니다.`, 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelector('#btn-add-job').onclick = function () {
        ctx.openModal('새 직업(1인 1역) 추가', `
          <form id="modal-add-job">
            <div class="form-group">
              <label>직업명</label>
              <input type="text" id="job-title" placeholder="예: 우유급식 도우미" required />
            </div>
            <div class="form-group">
              <label>역할 설명</label>
              <input type="text" id="job-desc" placeholder="우유 배부 및 빈 팩 정리" />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>기본 급여 (${unit})</label>
                <input type="number" id="job-salary" min="1" value="500" required />
              </div>
              <div class="form-group">
                <label>지급 주기</label>
                <select id="job-cycle">
                  <option value="weekly">주급</option>
                  <option value="monthly">월급</option>
                </select>
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">직업 저장</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-add-job').onsubmit = function (e) {
            e.preventDefault();
            state.jobs.push({
              id: L.generateId('job'),
              title: modalEl.querySelector('#job-title').value.trim(),
              description: modalEl.querySelector('#job-desc').value.trim(),
              salary: Number(modalEl.querySelector('#job-salary').value),
              cycle: modalEl.querySelector('#job-cycle').value
            });
            engine.save();
            ctx.closeModal();
            ctx.toast('새 직업이 추가되었습니다.', 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelectorAll('[data-del-job]').forEach(function (btn) {
        btn.onclick = function () {
          const jid = btn.getAttribute('data-del-job');
          state.jobs = state.jobs.filter(function (j) { return j.id !== jid; });
          state.students.forEach(function (s) { if (s.jobId === jid) s.jobId = null; });
          engine.save();
          ctx.toast('직업을 삭제했습니다.', 'success');
          ctx.refresh();
        };
      });

      container.querySelectorAll('[data-reward-stu]').forEach(function (btn) {
        btn.onclick = function () {
          TeacherModule.openRewardFineModal(ctx, btn.getAttribute('data-reward-stu'));
        };
      });

      container.querySelectorAll('[data-reset-pin]').forEach(function (btn) {
        btn.onclick = function () {
          const stu = engine.getStudent(btn.getAttribute('data-reset-pin'));
          if (stu) {
            stu.pin = '1234';
            engine.save();
            ctx.toast(`${stu.name} 학생의 PIN을 1234로 초기화했습니다.`, 'success');
          }
        };
      });
    },

    openRewardFineModal: function (ctx, preselectedStuId) {
      const engine = ctx.engine;
      const state = engine.state;
      const unit = state.classroom.currencyUnit;
      const options = state.students.map(function (s) {
        return `<option value="${s.id}" ${s.id === preselectedStuId ? 'selected' : ''}>${s.number}번 ${esc(s.name)}</option>`;
      }).join('');

      ctx.openModal('상금 지급 / 과태료 부과', `
        <form id="modal-rf-form">
          <div class="form-group">
            <label>대상 학생</label>
            <select id="rf-stu" required>${options}</select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>구분</label>
              <select id="rf-type">
                <option value="REWARD">🎁 칭찬 상금 (+)</option>
                <option value="FINE">⚠️ 과태료/벌금 (-)</option>
                <option value="LATE">⏰ 지각 벌금 (-)</option>
              </select>
            </div>
            <div class="form-group">
              <label>금액 (${unit})</label>
              <input type="number" id="rf-amount" min="1" value="100" required />
            </div>
          </div>
          <div class="form-group">
            <label>사유</label>
            <input type="text" id="rf-memo" placeholder="예: 청소 도우미 활동 / 숙제 미제출" required />
          </div>
          <button type="submit" class="btn btn-primary btn-block">처리하기</button>
        </form>
      `, function (modalEl) {
        const typeEl = modalEl.querySelector('#rf-type');
        const amountEl = modalEl.querySelector('#rf-amount');
        const memoEl = modalEl.querySelector('#rf-memo');
        // 지각을 고르면 설정된 금액과 사유를 자동으로 채움 (수정 가능)
        typeEl.onchange = function () {
          if (typeEl.value === 'LATE') {
            amountEl.value = engine.getLateFine();
            memoEl.value = '지각';
          } else if (memoEl.value === '지각') {
            amountEl.value = 100;
            memoEl.value = '';
          }
        };

        modalEl.querySelector('#modal-rf-form').onsubmit = function (e) {
          e.preventDefault();
          const stuId = modalEl.querySelector('#rf-stu').value;
          const kind = modalEl.querySelector('#rf-type').value;
          const amount = Number(modalEl.querySelector('#rf-amount').value);
          const memo = modalEl.querySelector('#rf-memo').value.trim();
          try {
            if (kind === 'REWARD') {
              engine.mintToStudent(stuId, amount, L.TX_TYPES.REWARD, memo);
              ctx.toast('상금을 지급했습니다.', 'success');
            } else {
              engine.chargeFineFromStudent(stuId, amount, memo);
              ctx.toast('과태료를 부과했습니다 (국고 귀속).', 'success');
            }
            ctx.closeModal();
            ctx.refresh();
          } catch (err) {
            ctx.toast(err.message, 'error');
          }
        };
      });
    },

    renderBankAndTax: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const unit = state.classroom.currencyUnit;

      const productRows = state.savingsProducts.map(function (p) {
        return `
          <tr>
            <td><strong>${esc(p.name)}</strong></td>
            <td>${p.type === 'DEPOSIT' ? '정기예금' : '정기적금'}</td>
            <td>${p.durationDays}일</td>
            <td><strong>${p.interestRate}%</strong></td>
            <td>${fmt(p.minAmount)} ~ ${fmt(p.maxAmount, unit)}</td>
            <td class="text-right">
              <button class="btn btn-outline btn-sm" data-toggle-prod="${p.id}">${p.active ? '판매중' : '중지됨'}</button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="6" class="text-center text-muted">등록된 예·적금 상품이 없습니다.</td></tr>';

      const activeSubs = state.savingsSubscriptions.filter(function (s) { return s.status === 'ACTIVE'; });
      const subRows = activeSubs.map(function (sub) {
        const stu = engine.getStudent(sub.studentId);
        return `
          <tr>
            <td>${stu ? stu.number + '번 ' + esc(stu.name) : '-'}</td>
            <td>${esc(sub.productName)}</td>
            <td class="text-right">${fmt(sub.principal, unit)}</td>
            <td class="text-right text-plus">${fmt(sub.expectedPayout, unit)} (${sub.interestRate}%)</td>
            <td>${L.formatShortDate(sub.maturityDate)}</td>
            <td class="text-right">
              <button class="btn btn-success btn-sm" data-settle-sub="${sub.id}" ${engine.isSavingsMatured(sub) ? '' : 'disabled title="만기일부터 정산할 수 있습니다"'}>만기정산</button>
              <button class="btn btn-outline btn-sm" data-cancel-sub="${sub.id}">중도해지</button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="6" class="text-center text-muted">현재 가입된 활성 예·적금이 없습니다.</td></tr>';

      const invoiceRows = state.taxInvoices.slice(0, 20).map(function (inv) {
        const stu = engine.getStudent(inv.studentId);
        const badge = inv.status === 'PAID'
          ? '<span class="badge badge-green">납부완료</span>'
          : '<span class="badge badge-red">미납</span>';
        return `
          <tr>
            <td>${stu ? stu.number + '번 ' + esc(stu.name) : '-'}</td>
            <td>${esc(inv.title)}</td>
            <td class="text-right">${fmt(inv.amount, unit)}</td>
            <td>${badge}</td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="4" class="text-center text-muted">발행된 세금 고지서가 없습니다.</td></tr>';

      container.innerHTML = `
        <div class="page-header">
          <h2>학급 은행 · 세금 · 국고</h2>
          <div class="page-actions">
            <button class="btn btn-outline" id="btn-new-savings">+ 예·적금 상품</button>
            <button class="btn btn-outline" id="btn-issue-tax">🧾 세금 고지서 발행</button>
            <button class="btn btn-primary" id="btn-spend-treasury">🏛️ 국고 공공 지출</button>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">학급 국고 잔액</div>
            <div class="stat-value">${fmt(engine.getTreasuryBalance(), unit)}</div>
            <div class="stat-sub">세금 및 과태료 누적</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">활성 예·적금 총액</div>
            <div class="stat-value">${fmt(engine.getTotalMoneySupply().savings, unit)}</div>
            <div class="stat-sub">가입 계좌 ${activeSubs.length}건</div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">예·적금 상품 관리</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>상품명</th>
                  <th>유형</th>
                  <th>기간</th>
                  <th>이율</th>
                  <th>가입 한도</th>
                  <th class="text-right">상태</th>
                </tr>
              </thead>
              <tbody>${productRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">학생 예·적금 가입 현황 (만기 정산)</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>학생</th>
                  <th>상품명</th>
                  <th class="text-right">원금</th>
                  <th class="text-right">만기 지급액</th>
                  <th>만기일</th>
                  <th class="text-right">정산</th>
                </tr>
              </thead>
              <tbody>${subRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">정기 세금 고지서 현황</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>학생</th>
                  <th>세목</th>
                  <th class="text-right">금액</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>${invoiceRows}</tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-toggle-prod]').forEach(function (btn) {
        btn.onclick = function () {
          const p = state.savingsProducts.find(function (x) { return x.id === btn.getAttribute('data-toggle-prod'); });
          if (p) {
            p.active = !p.active;
            engine.save();
            ctx.refresh();
          }
        };
      });

      container.querySelectorAll('[data-settle-sub]').forEach(function (btn) {
        btn.onclick = function () {
          try {
            engine.settleSavings(btn.getAttribute('data-settle-sub'), false);
            ctx.toast('만기 원금과 이자를 지급했습니다.', 'success');
            ctx.refresh();
          } catch (e) { ctx.toast(e.message, 'error'); }
        };
      });

      container.querySelectorAll('[data-cancel-sub]').forEach(function (btn) {
        btn.onclick = function () {
          try {
            engine.settleSavings(btn.getAttribute('data-cancel-sub'), true);
            ctx.toast('중도해지 처리가 완료되었습니다.', 'success');
            ctx.refresh();
          } catch (e) { ctx.toast(e.message, 'error'); }
        };
      });

      container.querySelector('#btn-new-savings').onclick = function () {
        ctx.openModal('새 예·적금 상품 만들기', `
          <form id="modal-sav-form">
            <div class="form-group">
              <label>상품명</label>
              <input type="text" id="sav-name" placeholder="예: 3주 알뜰 적금" required />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>유형</label>
                <select id="sav-type">
                  <option value="DEPOSIT">정기예금</option>
                  <option value="INSTALLMENT">정기적금</option>
                </select>
              </div>
              <div class="form-group">
                <label>기간 (일)</label>
                <input type="number" id="sav-days" min="1" value="14" required />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>만기 이율 (%)</label>
                <input type="number" id="sav-rate" min="1" max="100" value="15" required />
              </div>
              <div class="form-group">
                <label>중도해지 수수료 (%)</label>
                <input type="number" id="sav-penalty" min="0" max="50" value="5" required />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>최소 금액</label>
                <input type="number" id="sav-min" min="1" value="100" required />
              </div>
              <div class="form-group">
                <label>최대 금액</label>
                <input type="number" id="sav-max" min="1" value="5000" required />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">상품 등록</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-sav-form').onsubmit = function (e) {
            e.preventDefault();
            state.savingsProducts.push({
              id: L.generateId('sav'),
              name: modalEl.querySelector('#sav-name').value.trim(),
              type: modalEl.querySelector('#sav-type').value,
              durationDays: Number(modalEl.querySelector('#sav-days').value),
              interestRate: Number(modalEl.querySelector('#sav-rate').value),
              earlyCancelPenaltyRate: Number(modalEl.querySelector('#sav-penalty').value),
              minAmount: Number(modalEl.querySelector('#sav-min').value),
              maxAmount: Number(modalEl.querySelector('#sav-max').value),
              active: true
            });
            engine.save();
            ctx.closeModal();
            ctx.toast('새 예·적금 상품이 등록되었습니다.', 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelector('#btn-issue-tax').onclick = function () {
        ctx.openModal('전체 학생 세금 고지서 발행', `
          <form id="modal-tax-form">
            <div class="form-group">
              <label>세목 (고지서 제목)</label>
              <input type="text" id="tax-title" placeholder="예: 12월 교실 전기세 및 자리세" required />
            </div>
            <div class="form-group">
              <label>청구 금액 (${unit})</label>
              <input type="number" id="tax-amount" min="1" value="100" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block">전체 학생(${state.students.length}명)에게 발행</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-tax-form').onsubmit = function (e) {
            e.preventDefault();
            const title = modalEl.querySelector('#tax-title').value.trim();
            const amt = Number(modalEl.querySelector('#tax-amount').value);
            const ids = state.students.map(function (s) { return s.id; });
            engine.issueTaxInvoice(title, ids, amt);
            ctx.closeModal();
            ctx.toast(`${ids.length}명에게 세금 고지서를 발행했습니다.`, 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelector('#btn-spend-treasury').onclick = function () {
        ctx.openModal('학급 국고 공공 지출', `
          <form id="modal-spend-form">
            <p>현재 국고 잔액: <strong>${fmt(engine.getTreasuryBalance(), unit)}</strong></p>
            <div class="form-group">
              <label>지출 금액 (${unit})</label>
              <input type="number" id="spend-amt" min="1" value="200" required />
            </div>
            <div class="form-group">
              <label>공공 지출 사유 (학생들에게 공개됨)</label>
              <input type="text" id="spend-memo" placeholder="예: 학급 영화 관람 팝콘 구매" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block">국고 지출 기록</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-spend-form').onsubmit = function (e) {
            e.preventDefault();
            try {
              engine.spendTreasury(
                Number(modalEl.querySelector('#spend-amt').value),
                modalEl.querySelector('#spend-memo').value.trim()
              );
              ctx.closeModal();
              ctx.toast('국고 공공 지출이 기록되었습니다.', 'success');
              ctx.refresh();
            } catch (err) { ctx.toast(err.message, 'error'); }
          };
        });
      };
    },

    renderMarketAndStocks: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const unit = state.classroom.currencyUnit;

      const storeRows = state.storeItems.map(function (item) {
        return `
          <tr>
            <td>${esc(item.icon || '🛍️')} <strong>${esc(item.name)}</strong></td>
            <td class="text-right">${fmt(item.price, unit)}</td>
            <td class="text-center">${item.stock}개</td>
            <td class="text-right">
              <button class="btn btn-outline btn-sm" data-restock="${item.id}">+5 재고</button>
              <button class="btn btn-outline btn-sm" data-toggle-item="${item.id}">${item.active ? '판매중' : '중지'}</button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="4" class="text-center text-muted">등록된 상품이 없습니다.</td></tr>';

      const stockRows = state.stocks.map(function (stk) {
        const diff = stk.currentPrice - stk.previousPrice;
        const diffCls = diff > 0 ? 'text-plus' : (diff < 0 ? 'text-minus' : 'text-muted');
        const sign = diff > 0 ? '+' : '';
        return `
          <tr>
            <td><strong>${esc(stk.name)}</strong> <span class="text-muted">(${esc(stk.symbol)})</span></td>
            <td class="text-right"><strong>${fmt(stk.currentPrice, unit)}</strong></td>
            <td class="text-right ${diffCls}">${sign}${diff}</td>
            <td class="text-right">
              <button class="btn btn-primary btn-sm" data-edit-stock="${stk.id}">주가 변경 · 뉴스 발행</button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="4" class="text-center text-muted">등록된 종목이 없습니다.</td></tr>';

      container.innerHTML = `
        <div class="page-header">
          <h2>학급 상점 · 모의 주식 관리</h2>
          <div class="page-actions">
            <button class="btn btn-outline" id="btn-add-store-item">+ 상점 상품 추가</button>
            <button class="btn btn-primary" id="btn-add-stock">+ 주식 종목 추가</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">학급 상점 상품 목록</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>상품명</th>
                  <th class="text-right">가격 (부가세 별도)</th>
                  <th class="text-center">남은 재고</th>
                  <th class="text-right">관리</th>
                </tr>
              </thead>
              <tbody>${storeRows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">모의 주식 종목 및 시세 관리</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>종목명</th>
                  <th class="text-right">현재가</th>
                  <th class="text-right">직전 대비</th>
                  <th class="text-right">시세 조정</th>
                </tr>
              </thead>
              <tbody>${stockRows}</tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-restock]').forEach(function (btn) {
        btn.onclick = function () {
          const item = state.storeItems.find(function (i) { return i.id === btn.getAttribute('data-restock'); });
          if (item) {
            item.stock += 5;
            engine.save();
            ctx.refresh();
          }
        };
      });

      container.querySelectorAll('[data-toggle-item]').forEach(function (btn) {
        btn.onclick = function () {
          const item = state.storeItems.find(function (i) { return i.id === btn.getAttribute('data-toggle-item'); });
          if (item) {
            item.active = !item.active;
            engine.save();
            ctx.refresh();
          }
        };
      });

      container.querySelector('#btn-add-store-item').onclick = function () {
        ctx.openModal('상점 상품 등록', `
          <form id="modal-store-form">
            <div class="form-row">
              <div class="form-group">
                <label>상품명</label>
                <input type="text" id="item-name" placeholder="예: 체육 자유시간 10분권" required />
              </div>
              <div class="form-group">
                <label>아이콘 이모지</label>
                <input type="text" id="item-icon" value="🎟️" />
              </div>
            </div>
            <div class="form-group">
              <label>설명</label>
              <input type="text" id="item-desc" placeholder="상품 사용 조건 및 설명" />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>가격 (${unit})</label>
                <input type="number" id="item-price" min="1" value="500" required />
              </div>
              <div class="form-group">
                <label>재고 수량</label>
                <input type="number" id="item-stock" min="1" value="10" required />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">등록하기</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-store-form').onsubmit = function (e) {
            e.preventDefault();
            state.storeItems.push({
              id: L.generateId('item'),
              name: modalEl.querySelector('#item-name').value.trim(),
              icon: modalEl.querySelector('#item-icon').value.trim() || '🎟️',
              description: modalEl.querySelector('#item-desc').value.trim(),
              price: Number(modalEl.querySelector('#item-price').value),
              stock: Number(modalEl.querySelector('#item-stock').value),
              maxPerStudent: 3,
              active: true
            });
            engine.save();
            ctx.closeModal();
            ctx.toast('상점 상품이 등록되었습니다.', 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelector('#btn-add-stock').onclick = function () {
        ctx.openModal('새 모의 주식 종목 등록', `
          <form id="modal-stock-add">
            <div class="form-row">
              <div class="form-group">
                <label>종목명</label>
                <input type="text" id="stk-name" placeholder="예: 우리반 출석률" required />
              </div>
              <div class="form-group">
                <label>티커(영문)</label>
                <input type="text" id="stk-sym" placeholder="ATTEND" required />
              </div>
            </div>
            <div class="form-group">
              <label>설명</label>
              <input type="text" id="stk-desc" placeholder="지각 없는 날이 늘어나면 상승합니다." />
            </div>
            <div class="form-group">
              <label>기준 주가 (${unit})</label>
              <input type="number" id="stk-price" min="1" value="100" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block">종목 상장</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-stock-add').onsubmit = function (e) {
            e.preventDefault();
            const p = Number(modalEl.querySelector('#stk-price').value);
            state.stocks.push({
              id: L.generateId('stk'),
              symbol: modalEl.querySelector('#stk-sym').value.trim().toUpperCase(),
              name: modalEl.querySelector('#stk-name').value.trim(),
              description: modalEl.querySelector('#stk-desc').value.trim(),
              currentPrice: p,
              previousPrice: p,
              history: [{ price: p, date: new Date().toISOString() }]
            });
            engine.save();
            ctx.closeModal();
            ctx.toast('새 주식 종목이 상장되었습니다.', 'success');
            ctx.refresh();
          };
        });
      };

      container.querySelectorAll('[data-edit-stock]').forEach(function (btn) {
        btn.onclick = function () {
          const stk = state.stocks.find(function (s) { return s.id === btn.getAttribute('data-edit-stock'); });
          if (!stk) return;
          ctx.openModal(`${stk.name} 시세 업데이트`, `
            <form id="modal-stk-update">
              <p>현재가: <strong>${fmt(stk.currentPrice, unit)}</strong></p>
              <div class="form-group">
                <label>새 주가 (${unit})</label>
                <input type="number" id="upd-price" min="1" value="${stk.currentPrice}" required />
              </div>
              <div class="form-group">
                <label>학급 경제 뉴스 제목 (선택)</label>
                <input type="text" id="upd-news-title" placeholder="예: [공시] 이번 주 100% 출석 달성!" />
              </div>
              <div class="form-group">
                <label>뉴스 내용 (선택)</label>
                <textarea id="upd-news-body" rows="3" placeholder="주가 변동 이유를 학생들에게 알려주세요."></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-block">주가 반영 및 공시</button>
            </form>
          `, function (modalEl) {
            modalEl.querySelector('#modal-stk-update').onsubmit = function (e) {
              e.preventDefault();
              try {
                engine.updateStockPrice(
                  stk.id,
                  Number(modalEl.querySelector('#upd-price').value),
                  modalEl.querySelector('#upd-news-title').value.trim(),
                  modalEl.querySelector('#upd-news-body').value.trim()
                );
                ctx.closeModal();
                ctx.toast('주가가 업데이트되었습니다.', 'success');
                ctx.refresh();
              } catch (err) { ctx.toast(err.message, 'error'); }
            };
          });
        };
      });
    },

    renderSettings: function (container, ctx) {
      const engine = ctx.engine;
      const cls = engine.state.classroom;

      container.innerHTML = `
        <div class="page-header">
          <h2>학급 경제 설정 · 데이터 백업</h2>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">학급 기본 및 세율 설정</h3>
            <form id="settings-form">
              <div class="form-group">
                <label>학급명</label>
                <input type="text" id="set-name" value="${esc(cls.name)}" required />
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>학급 코드</label>
                  <input type="text" id="set-code" value="${esc(cls.classCode)}" required />
                </div>
                <div class="form-group">
                  <label>교사 PIN</label>
                  <input type="text" id="set-pin" value="${esc(cls.teacherPin)}" required />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>화폐 단위</label>
                  <input type="text" id="set-unit" value="${esc(cls.currencyUnit)}" required />
                </div>
                <div class="form-group">
                  <label>초기 자본금</label>
                  <input type="number" id="set-cap" min="0" value="${cls.initialCapital}" required />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>소득세율 (%)</label>
                  <input type="number" id="set-income-tax" min="0" max="50" value="${cls.incomeTaxRate}" required />
                </div>
                <div class="form-group">
                  <label>부가세율 (%)</label>
                  <input type="number" id="set-vat" min="0" max="50" value="${cls.vatRate}" required />
                </div>
              </div>
              <div class="form-group">
                <label>학생 1인당 하루 송금 한도 (0이면 송금 금지)</label>
                <input type="number" id="set-p2p" min="0" value="${cls.p2pDailyLimit}" required />
              </div>
              <div class="form-group">
                <label>지각 벌금 (1회)</label>
                <input type="number" id="set-late" min="1" value="${engine.getLateFine()}" required />
              </div>
              <button type="submit" class="btn btn-primary btn-block">설정 저장</button>
            </form>
          </div>

          <div class="card">
            <h3 class="card-title">데이터 백업 · 리포트 · 초기화</h3>
            <p class="text-muted" style="font-size:13.5px;">모든 데이터는 브라우저에 안전하게 저장됩니다. 다른 기기로 옮기거나 학기말 보관을 위해 JSON 백업을 권장합니다.</p>
            <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px;">
              <button class="btn btn-outline" id="btn-export-json">💾 전체 데이터 JSON 백업 다운로드</button>
              <label class="btn btn-outline" style="cursor:pointer;">
                📂 JSON 백업 파일 불러오기
                <input type="file" id="input-import-json" accept=".json" class="hidden" />
              </label>
              <button class="btn btn-outline" id="btn-export-csv">📊 학생 자산 리포트 CSV 다운로드</button>
              <hr style="border:none;border-top:1px solid var(--border);width:100%;margin:8px 0;" />
              <button class="btn btn-danger" id="btn-reset-demo">🔄 데모 데이터로 초기화</button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#settings-form').onsubmit = function (e) {
        e.preventDefault();
        cls.name = container.querySelector('#set-name').value.trim();
        cls.classCode = container.querySelector('#set-code').value.trim();
        cls.teacherPin = container.querySelector('#set-pin').value.trim();
        cls.currencyUnit = container.querySelector('#set-unit').value.trim();
        cls.currencyName = cls.currencyUnit;
        cls.initialCapital = Number(container.querySelector('#set-cap').value);
        cls.incomeTaxRate = Number(container.querySelector('#set-income-tax').value);
        cls.vatRate = Number(container.querySelector('#set-vat').value);
        cls.p2pDailyLimit = Number(container.querySelector('#set-p2p').value);
        cls.lateFine = Number(container.querySelector('#set-late').value);
        engine.save();
        ctx.toast('학급 설정이 저장되었습니다.', 'success');
        ctx.refresh();
      };

      container.querySelector('#btn-export-json').onclick = function () {
        const blob = new Blob([JSON.stringify(engine.state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `학급경제백업_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      };

      container.querySelector('#input-import-json').onchange = function (e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(reader.result);
            if (!parsed.classroom || !parsed.accounts) throw new Error('올바른 백업 파일이 아닙니다.');
            engine.state = parsed;
            engine.save();
            ctx.toast('백업 데이터를 복원했습니다.', 'success');
            ctx.refresh();
          } catch (err) {
            ctx.toast(err.message, 'error');
          }
        };
        reader.readAsText(file);
      };

      container.querySelector('#btn-export-csv').onclick = function () {
        const rows = [['번호', '이름', '보통예금', '예적금', '주식평가액', '총자산', '신용점수']];
        engine.state.students.forEach(function (s) {
          const c = engine.getStudentBalance(s.id);
          const sv = engine.getStudentSavingsTotal(s.id);
          const st = engine.getStudentStockValue(s.id);
          rows.push([s.number, s.name, c, sv, st, c + sv + st, s.creditScore || 700]);
        });
        const csv = '\uFEFF' + rows.map(function (r) { return r.join(','); }).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `학생자산리포트_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      };

      container.querySelector('#btn-reset-demo').onclick = function () {
        if (!confirm('현재 데이터를 모두 지우고 초기 데모 학급으로 되돌리시겠습니까?')) return;
        engine.state = L.createDemoState();
        engine.save();
        ctx.toast('데모 데이터로 초기화했습니다.', 'success');
        ctx.refresh();
      };
    },

    renderGroups: function (container, ctx) {
      const engine = ctx.engine;
      const state = engine.state;
      const unit = state.classroom.currencyUnit;
      const groups = state.groups || [];

      const groupCards = groups.map(function (g) {
        const bal = engine.getGroupBalance(g.id);
        const membersText = g.memberIds.map(function (sid) {
          const s = engine.getStudent(sid);
          if (!s) return '';
          return (s.id === g.leaderId ? '👑' : '') + s.number + '번 ' + esc(s.name);
        }).filter(Boolean).join(', ') || '모둠원 없음';

        return `
          <div class="item-card">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="badge badge-green">모둠원 ${g.memberIds.length}명</span>
                <strong style="font-size:16px;color:var(--primary);">${fmt(bal, unit)}</strong>
              </div>
              <h4 style="margin:8px 0 4px;">🏕️ ${esc(g.name)}</h4>
              <p class="text-muted" style="font-size:12.5px;margin:0 0 8px;">${esc(g.description || '모둠 협동 활동 공간')}</p>
              <div style="font-size:12px;color:var(--text);"><strong>구성원:</strong> ${membersText}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" style="flex:1;" data-enter-group="${g.id}">방 입장하기</button>
              <button class="btn btn-outline btn-sm" data-reward-group="${g.id}">상금/벌금</button>
            </div>
          </div>
        `;
      }).join('') || '<p class="text-muted">아직 생성된 모둠 활동방이 없습니다. 새 모둠 방을 만들어 보세요!</p>';

      container.innerHTML = `
        <div class="page-header">
          <h2>모둠 활동방 관리</h2>
          <div class="page-actions">
            <button class="btn btn-primary" id="btn-create-group">+ 새 모둠방 만들기</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">학급 모둠 방 목록 (${groups.length}개)</h3>
          <div class="grid-3">${groupCards}</div>
        </div>
      `;

      container.querySelector('#btn-create-group').onclick = function () {
        const sorted = state.students.slice().sort(function (a, b) { return a.number - b.number; });
        const stuChecks = sorted.map(function (s) {
          return `
            <label style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;background:var(--surface-alt);border:1px solid var(--border);border-radius:6px;font-size:12.5px;cursor:pointer;">
              <input type="checkbox" class="grp-stu-cb" value="${s.id}" />
              <span>${s.number}번 ${esc(s.name)}</span>
            </label>
          `;
        }).join('');

        ctx.openModal('새 모둠 활동방 만들기', `
          <form id="modal-create-grp">
            <div class="form-group">
              <label>모둠 방 이름</label>
              <input type="text" id="grp-name" placeholder="예: 3모둠 · 무지개경제팀" required />
            </div>
            <div class="form-group">
              <label>모둠 목표 / 활동 설명</label>
              <input type="text" id="grp-desc" placeholder="예: 학급 환경 캠페인 및 공동 저축 목표" />
            </div>
            <div class="form-group">
              <label>모둠원 선택</label>
              <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:160px;overflow-y:auto;padding:4px 0;">
                ${stuChecks || '<span class="text-muted">등록된 학생이 없습니다.</span>'}
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block">모둠방 개설</button>
          </form>
        `, function (modalEl) {
          modalEl.querySelector('#modal-create-grp').onsubmit = function (e) {
            e.preventDefault();
            const memberIds = Array.from(modalEl.querySelectorAll('.grp-stu-cb:checked')).map(function (cb) { return cb.value; });
            try {
              engine.createGroup(
                modalEl.querySelector('#grp-name').value.trim(),
                modalEl.querySelector('#grp-desc').value.trim(),
                memberIds,
                memberIds[0] || null
              );
              ctx.closeModal();
              ctx.toast('새 모둠 활동방이 개설되었습니다!', 'success');
              ctx.refresh();
            } catch (err) { ctx.toast(err.message, 'error'); }
          };
        });
      };

      container.querySelectorAll('[data-reward-group]').forEach(function (btn) {
        btn.onclick = function () {
          const grp = engine.getGroup(btn.getAttribute('data-reward-group'));
          if (!grp) return;
          ctx.openModal(`${grp.name} 상금/벌금`, `
            <form id="modal-grp-rf">
              <div class="form-row">
                <div class="form-group">
                  <label>구분</label>
                  <select id="grp-rf-type">
                    <option value="REWARD">🎁 모둠 상금 (+)</option>
                    <option value="FINE">⚠️ 모둠 과태료 (-)</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>금액 (${unit})</label>
                  <input type="number" id="grp-rf-amt" min="1" value="200" required />
                </div>
              </div>
              <div class="form-group">
                <label>사유</label>
                <input type="text" id="grp-rf-memo" placeholder="예: 협동 미션 완료" required />
              </div>
              <button type="submit" class="btn btn-primary btn-block">처리하기</button>
            </form>
          `, function (modalEl) {
            modalEl.querySelector('#modal-grp-rf').onsubmit = function (e) {
              e.preventDefault();
              try {
                const kind = modalEl.querySelector('#grp-rf-type').value;
                const amt = Number(modalEl.querySelector('#grp-rf-amt').value);
                const memo = modalEl.querySelector('#grp-rf-memo').value.trim();
                if (kind === 'REWARD') {
                  engine.rewardGroup(grp.id, amt, memo);
                  ctx.toast('모둠 상금을 지급했습니다.', 'success');
                } else {
                  engine.fineGroup(grp.id, amt, memo);
                  ctx.toast('모둠 과태료를 부과했습니다.', 'success');
                }
                ctx.closeModal();
                ctx.refresh();
              } catch (err) { ctx.toast(err.message, 'error'); }
            };
          });
        };
      });

      container.querySelectorAll('[data-enter-group]').forEach(function (btn) {
        btn.onclick = function () {
          TeacherModule.openGroupRoomModal(ctx, btn.getAttribute('data-enter-group'));
        };
      });
    },

    openDraftReader: function (ctx, groupId, draftId) {
      const engine = ctx.engine;
      const grp = engine.getGroup(groupId);
      const draft = grp && (grp.drafts || []).find(function (d) { return d.id === draftId; });
      if (!draft) return;

      ctx.openModal(draft.title, `
        <div class="text-muted" style="font-size:12.5px;margin-bottom:10px;">
          ${esc(grp.name)} · 처음 쓴 사람 ${esc(draft.authorName)} · 마지막 수정 ${esc(draft.updatedBy)} ${L.formatDate(draft.updatedAt)} · ${fmt(draft.content.length)}자
        </div>
        <div id="draft-read-body" style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8;padding:14px;background:var(--surface-alt);border-radius:8px;margin-bottom:14px;">${esc(draft.content) || '<span class="text-muted">내용이 없습니다.</span>'}</div>
        <div style="display:flex;justify-content:space-between;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-draft-back">← 모둠방으로</button>
          <button type="button" class="btn btn-danger btn-sm" id="btn-draft-remove">원고 삭제</button>
        </div>
      `, function (modalEl) {
        modalEl.querySelector('#btn-draft-back').onclick = function () { TeacherModule.openGroupRoomModal(ctx, groupId); };
        modalEl.querySelector('#btn-draft-remove').onclick = function () {
          if (!confirm(`'${draft.title}' 원고를 삭제할까요? 되돌릴 수 없습니다.`)) return;
          try {
            engine.deleteGroupDraft(groupId, draftId);
            ctx.toast('원고를 삭제했습니다.', 'success');
            TeacherModule.openGroupRoomModal(ctx, groupId);
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      });
    },

    openGroupRoomModal: function (ctx, groupId) {
      const engine = ctx.engine;
      const grp = engine.getGroup(groupId);
      if (!grp) return;
      const unit = engine.state.classroom.currencyUnit;
      const bal = engine.getGroupBalance(grp.id);

      const notesHtml = (grp.notes || []).slice(0, 10).map(function (n) {
        return `
          <div style="padding:8px 10px;background:var(--surface-alt);border-radius:8px;margin-bottom:6px;font-size:13px;">
            <div><strong>${esc(n.authorName)}</strong> <span class="text-muted" style="font-size:11.5px;">${L.formatDate(n.createdAt)}</span></div>
            <div style="margin-top:2px;">${esc(n.content)}</div>
          </div>
        `;
      }).join('') || '<p class="text-muted" style="font-size:13px;">아직 작성된 모둠 활동 기록이 없습니다.</p>';

      const draftsHtml = (grp.drafts || []).map(function (d) {
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
            <div style="min-width:0;">
              <strong style="font-size:13.5px;overflow-wrap:anywhere;">${esc(d.title)}</strong>
              <div class="text-muted" style="font-size:12px;">${fmt(d.content.length)}자 · 마지막 수정 ${esc(d.updatedBy)} ${L.formatDate(d.updatedAt)}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" style="flex-shrink:0;" data-read-draft="${d.id}">읽기</button>
          </div>
        `;
      }).join('') || '<p class="text-muted" style="font-size:13px;">아직 작성한 원고가 없습니다.</p>';

      ctx.openModal(`🏕️ ${grp.name}`, `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--primary-soft);border-radius:10px;margin-bottom:14px;">
          <div>
            <div style="font-size:12px;color:var(--text-muted);">모둠 공동 통장 잔액</div>
            <strong style="font-size:20px;">${fmt(bal, unit)}</strong>
          </div>
          <button type="button" class="btn btn-success btn-sm" id="btn-grp-distribute">모둠원 균등 분배</button>
        </div>

        <form id="modal-grp-note-form" style="display:flex;gap:8px;margin-bottom:14px;">
          <input type="text" id="grp-note-input" placeholder="선생님 피드백 또는 공지 남기기..." style="flex:1;padding:8px 10px;border:1px solid var(--border);border-radius:8px;" required />
          <button type="submit" class="btn btn-primary btn-sm">등록</button>
        </form>

        <div style="max-height:220px;overflow-y:auto;margin-bottom:14px;">
          ${notesHtml}
        </div>

        <h4 style="margin:0 0 6px;font-size:14px;">📝 모둠 원고</h4>
        <div style="max-height:200px;overflow-y:auto;margin-bottom:14px;">
          ${draftsHtml}
        </div>

        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="btn btn-danger btn-sm" id="btn-grp-delete">모둠방 삭제</button>
        </div>
      `, function (modalEl) {
        modalEl.querySelector('#btn-grp-distribute').onclick = function () {
          try {
            const share = engine.distributeGroupFunds(grp.id);
            ctx.toast(`모둠원 1인당 ${fmt(share, unit)}씩 균등 분배했습니다!`, 'success');
            TeacherModule.openGroupRoomModal(ctx, grp.id);
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };

        modalEl.querySelector('#modal-grp-note-form').onsubmit = function (e) {
          e.preventDefault();
          const txt = modalEl.querySelector('#grp-note-input').value.trim();
          engine.postGroupNote(grp.id, '선생님', txt);
          TeacherModule.openGroupRoomModal(ctx, grp.id);
        };

        modalEl.querySelectorAll('[data-read-draft]').forEach(function (btn) {
          btn.onclick = function () { TeacherModule.openDraftReader(ctx, grp.id, btn.getAttribute('data-read-draft')); };
        });

        modalEl.querySelector('#btn-grp-delete').onclick = function () {
          if (!confirm(`'${grp.name}' 모둠방을 삭제하시겠습니까?\n활동 기록과 원고도 함께 삭제됩니다.\n남은 돈은 모둠원에게 똑같이 나누고, 나머지는 국고로 보냅니다.`)) return;
          try {
            const result = engine.deleteGroup(grp.id);
            ctx.closeModal();
            ctx.toast(`모둠방을 삭제했습니다. (1인당 ${fmt(result.share, unit)} 분배, 국고 ${fmt(result.remainder, unit)})`, 'success');
            ctx.refresh();
          } catch (err) { ctx.toast(err.message, 'error'); }
        };
      });
    }
  };

  global.TeacherModule = TeacherModule;
})(window);
