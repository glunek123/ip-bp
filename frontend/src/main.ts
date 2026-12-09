import { createApp } from 'vue';
import App from './app/App.vue';
import { router } from './app/router';
import { pinia } from './app/pinia';
import {
  clearGlobalError,
  installGlobalErrorHandlers,
} from './app/error-feedback';
import { onUnauthorized } from './api/http';
import { installDateInputClickPicker } from './app/date-input-picker';
import { useAuthStore } from './stores/auth';
import 'element-plus/es/components/button/style/css';
import 'element-plus/es/components/checkbox/style/css';
import 'element-plus/es/components/date-picker/style/css';
import 'element-plus/es/components/dialog/style/css';
import 'element-plus/es/components/dropdown/style/css';
import 'element-plus/es/components/message/style/css';
import 'element-plus/es/components/popper/style/css';
import 'element-plus/es/components/tooltip/style/css';
import 'element-plus/es/components/drawer/style/css';
import 'element-plus/es/components/input/style/css';
import 'element-plus/es/components/select/style/css';
import './styles/global.css';
import './styles/case-workspace.css';
import './styles/operations.css';

onUnauthorized(() => {
  useAuthStore(pinia).clear();
  if (router.currentRoute.value.path !== '/login') {
    void router.replace({
      path: '/login',
      query: { returnTo: router.currentRoute.value.fullPath },
    });
  }
});

router.afterEach(() => {
  clearGlobalError();
});

const app = createApp(App);
installGlobalErrorHandlers(app);
installDateInputClickPicker();
app.use(pinia).use(router).mount('#app');
