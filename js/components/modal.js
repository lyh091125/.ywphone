/* modal.js · 模态 / 通知面板开关（走项目既有实现，保留 R97 的手势与包装） */
(function (W, D) {
  'use strict';
  var M = {
    openNotifications: function () { if (typeof W.openNotificationCenter === 'function') W.openNotificationCenter(); },
    closeNotifications: function () { if (typeof W.closeNotificationCenter === 'function') W.closeNotificationCenter(); },
    toggleNotifications: function () {
      var n = D.getElementById('notificationCenter');
      if (!n) return;
      if (n.classList.contains('active')) M.closeNotifications(); else M.openNotifications();
    },
    isOpen: function (id) {
      var e = D.getElementById(id);
      return !!(e && (e.classList.contains('active') || e.classList.contains('show')));
    }
  };
  W.YWModal = M;
})(window, document);
