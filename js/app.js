/**
 * 애플리케이션 진입점: 로그인, 라우팅, 모달, 토스트 관리
 */
(function (global) {
  'use strict';

  const L = global.ClassEconomyLedger;
  const Teacher = global.TeacherModule;
  const Student = global.StudentModule;

  const engine = L.loadOrCreateEngine();

  const session = {
    role: null, // 'teacher' | 'student'
    studentId: null,
    activeTab: 'dashboard'
  };

  // DOM 요소
  const loginView = document.getElementById('login-view');
  const workspaceView = document.getElementById('workspace-view');
  const loginClassTitle = document.getElementById('login-class-title');
  const stuSelect = document.getElementById('stu-select');
  const stuClassCodeInput = document.getElementById('stu-class-code');
  const stuPinInput = document.getElementById('stu-pin');
  const teacherPinInput = document.getElementById('teacher-pin');
  const studentLoginForm = document.getElementById('student-login-form');
  const teacherLoginForm = document.getElementById('teacher-login-form');
  const sideNav = document.getElementById('side-nav');
  const mainContent = document.getElementById('main-content');
  const topbarClassName = document.getElementById('topbar-class-name');
  const topbarUserRole = document.getElementById('topbar-user-role');
  const topbarBalancePill = document.getElementById('topbar-balance-pill');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const toastContainer = document.getElementById('toast-container');

  function toast(message, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3000);
  }

  engine.onSaveError = function () {
    toast('저장하지 못했습니다! 화면을 닫지 말고 학급 설정에서 JSON 백업을 받아 주세요.', 'error');
  };

  // 창에 저장하지 않은 글이 있으면 true를 돌려주는 함수
  let hasUnsaved = null;

  // isDirty를 넘기면 저장하지 않은 글이 있을 때 닫기 전에 확인
  function openModal(title, htmlContent, onBind, isDirty) {
    hasUnsaved = isDirty || null;
    modalTitle.textContent = title;
    modalBody.innerHTML = htmlContent;
    modalBackdrop.classList.remove('hidden');
    if (typeof onBind === 'function') {
      onBind(modalBody);
    }
  }

  function closeModal() {
    hasUnsaved = null;
    modalBackdrop.classList.add('hidden');
    modalBody.innerHTML = '';
  }

  function requestCloseModal() {
    if (hasUnsaved && hasUnsaved() && !confirm('저장하지 않은 글이 있습니다. 저장하지 않고 닫을까요?')) return;
    closeModal();
  }

  window.addEventListener('beforeunload', function (e) {
    if (hasUnsaved && hasUnsaved()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  document.getElementById('modal-close').onclick = requestCloseModal;
  modalBackdrop.onclick = function (e) {
    if (e.target === modalBackdrop) requestCloseModal();
  };

  function populateLoginUI() {
    const cls = engine.state.classroom;
    loginClassTitle.textContent = cls.name;
    stuClassCodeInput.value = cls.classCode;
    // 공용 기기에서 앞 사람의 PIN이 남지 않도록 비움
    stuPinInput.value = '';
    teacherPinInput.value = '';

    const sorted = engine.state.students.slice().sort(function (a, b) { return a.number - b.number; });
    stuSelect.innerHTML = sorted.map(function (s) {
      return `<option value="${s.id}">${s.number}번 ${s.name}</option>`;
    }).join('') || '<option value="">등록된 학생이 없습니다</option>';
  }

  // 로그인 탭 전환
  document.querySelectorAll('[data-login-tab]').forEach(function (tabBtn) {
    tabBtn.onclick = function () {
      document.querySelectorAll('[data-login-tab]').forEach(function (b) { b.classList.remove('active'); });
      tabBtn.classList.add('active');
      const target = tabBtn.getAttribute('data-login-tab');
      if (target === 'student') {
        studentLoginForm.classList.remove('hidden');
        teacherLoginForm.classList.add('hidden');
      } else {
        studentLoginForm.classList.add('hidden');
        teacherLoginForm.classList.remove('hidden');
      }
    };
  });

  // 학생 로그인
  studentLoginForm.onsubmit = function (e) {
    e.preventDefault();
    const code = stuClassCodeInput.value.trim();
    const stuId = stuSelect.value;
    const pin = stuPinInput.value.trim();

    if (code !== engine.state.classroom.classCode) {
      toast('학급 코드가 일치하지 않습니다.', 'error');
      return;
    }
    const stu = engine.getStudent(stuId);
    if (!stu || stu.pin !== pin) {
      toast('학생 정보 또는 PIN 번호가 올바르지 않습니다.', 'error');
      return;
    }

    session.role = 'student';
    session.studentId = stu.id;
    session.activeTab = 'wallet';
    enterWorkspace();
  };

  // 교사 로그인
  teacherLoginForm.onsubmit = function (e) {
    e.preventDefault();
    const pin = teacherPinInput.value.trim();
    if (pin !== engine.state.classroom.teacherPin) {
      toast('교사 관리자 PIN이 올바르지 않습니다.', 'error');
      return;
    }
    session.role = 'teacher';
    session.studentId = null;
    session.activeTab = 'dashboard';
    enterWorkspace();
  };

  // 로그아웃
  document.getElementById('btn-logout').onclick = function () {
    session.role = null;
    session.studentId = null;
    workspaceView.classList.add('hidden');
    loginView.classList.remove('hidden');
    populateLoginUI();
  };

  function enterWorkspace() {
    loginView.classList.add('hidden');
    workspaceView.classList.remove('hidden');
    renderWorkspace();
  }

  const ctx = {
    engine: engine,
    session: session,
    mainEl: mainContent,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    navigate: function (tabId) {
      session.activeTab = tabId;
      renderWorkspace();
    },
    refresh: function () {
      renderWorkspace();
    }
  };

  function renderWorkspace() {
    const cls = engine.state.classroom;
    topbarClassName.textContent = cls.name;

    if (session.role === 'teacher') {
      topbarUserRole.textContent = '교사 관리자 (중앙은행)';
      topbarBalancePill.classList.remove('hidden');
      topbarBalancePill.textContent = `국고: ${engine.getTreasuryBalance().toLocaleString('ko-KR')} ${cls.currencyUnit}`;
      renderNav(Teacher.navItems);
      Teacher.render(session.activeTab, ctx);
    } else if (session.role === 'student') {
      const stu = engine.getStudent(session.studentId);
      if (!stu) return;
      topbarUserRole.textContent = `${stu.number}번 ${stu.name} (학생)`;
      topbarBalancePill.classList.remove('hidden');
      topbarBalancePill.textContent = `잔액: ${engine.getStudentBalance(stu.id).toLocaleString('ko-KR')} ${cls.currencyUnit}`;
      renderNav(Student.navItems);
      Student.render(session.activeTab, ctx);
    }
  }

  function renderNav(items) {
    sideNav.innerHTML = items.map(function (item) {
      const activeCls = item.id === session.activeTab ? 'active' : '';
      return `<button type="button" class="nav-item ${activeCls}" data-nav="${item.id}">${item.label}</button>`;
    }).join('');

    sideNav.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.onclick = function () {
        session.activeTab = btn.getAttribute('data-nav');
        renderWorkspace();
      };
    });
  }

  // 초기화
  populateLoginUI();
})(window);
