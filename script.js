// ===== 授权密钥校验 =====
const ACCESS_KEY = "8888";
const authOverlay = document.getElementById("auth-overlay");
const authBtn = document.getElementById("auth-btn");
const authInput = document.getElementById("auth-input");
const authError = document.getElementById("auth-error");

authOverlay.style.display = "none"; // 取消授权界面

// ===== 模式切换（正向定价 / 反推利润） =====
const forwardBtn = document.getElementById("forwardBtn");
const reverseBtn = document.getElementById("reverseBtn");
const forwardPanel = document.getElementById("forwardPanel");
const reversePanel = document.getElementById("reversePanel");

forwardBtn.addEventListener("click", () => {
  forwardBtn.classList.add("active");
  reverseBtn.classList.remove("active");
  forwardPanel.classList.add("show");
  reversePanel.classList.remove("show");
});

reverseBtn.addEventListener("click", () => {
  reverseBtn.classList.add("active");
  forwardBtn.classList.remove("active");
  reversePanel.classList.add("show");
  forwardPanel.classList.remove("show");
});

// ===== 导航平滑滚动 =====
document.querySelectorAll('.nav-links a').forEach(link => {
  link.addEventListener('click', function(e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (!target) return;
    window.scrollTo({
      top: target.offsetTop - 80,
      behavior: 'smooth'
    });
  });
});

// ===== 汇率获取 =====
let rates = {
  GBP: 9.0,
  EUR: 7.8,
  JPY: 0.048
};

async function fetchRates() {
  try {
    const res = await fetch('https://api.exchangerate.host/latest?base=CNY');
    const data = await res.json();
    rates = {
      GBP: 1 / data.rates.GBP,
      EUR: 1 / data.rates.EUR,
      JPY: 1 / data.rates.JPY
    };
  } catch (e) {
    // 如果接口失败，保留默认rates
  }

  const liveRatesEl = document.getElementById("liveRates");
  liveRatesEl.textContent =
    "💡 实时汇率（来自 Fixer） | GBP " + rates.GBP.toFixed(2) +
    " | EUR " + rates.EUR.toFixed(2) +
    " | JPY " + rates.JPY.toFixed(3);

  calcForward();
  calcReverse();
}

// ===== 符号获取 =====
function getSymbol(currency) {
  switch(currency) {
    case 'GBP': return '£';
    case 'EUR': return '€';
    case 'JPY': return '¥';
    default: return '¥';
  }
}

// ===== 运费逻辑 =====
const euUkRates = {
  GBP: { parcel: 1.86, perKg: 5.1 },
  EUR: { parcel: 3.3,  perKg: 4.1 }
};
const jpTiers = [
  { maxKg: 1,  parcel: 530, perKg: 200 },
  { maxKg: 2,  parcel: 520, perKg: 240 },
  { maxKg: 5,  parcel: 510, perKg: 290 },
  { maxKg: 10, parcel: 500, perKg: 295 },
  { maxKg: 20, parcel: 500, perKg: 320 },
  { maxKg: 30, parcel: 500, perKg: 325 }
];

function getShippingParams(country, weightKg) {
  if (country === 'JPY') {
    let tier = jpTiers[jpTiers.length - 1];
    for (const t of jpTiers) {
      if (weightKg <= t.maxKg) {
        tier = t;
        break;
      }
    }
    return { parcel: tier.parcel, perKg: tier.perKg };
  } else {
    const base = euUkRates[country];
    return { parcel: base.parcel, perKg: base.perKg };
  }
}

// ===== 修正逻辑: (头程 + 末端) * 重量 =====
function calcShippingLocal(country, weightKg) {
  const p = getShippingParams(country, weightKg);
  return (p.parcel + p.perKg) * weightKg;
}

// ===== 运费明细更新 =====
function updateShippingDetail(targetId, country, weightKg, rmbPerLocal) {
  const params = getShippingParams(country, weightKg);
  const symbol = getSymbol(country);

  const totalLocal = (params.parcel + params.perKg) * weightKg;
  const totalRmb = totalLocal * rmbPerLocal;

  const html = `
    <div class="ship-header">运费明细（Cargo Cost Details）</div>
    <div class="ship-note">
      当前汇率：1 ${country} = ${rmbPerLocal.toFixed(3)} RMB<br>
      运费公式：(头程 + 末端) × 重量 = (${params.parcel} + ${params.perKg}) × ${weightKg} = ${totalLocal.toFixed(1)} ${country}
    </div>
    <table class="shipping-table">
      <thead>
        <tr><th>项目</th><th>数值（${country}）</th><th>折合人民币</th></tr>
      </thead>
      <tbody>
        <tr><td>总运费</td><td>${symbol}${totalLocal.toFixed(1)}</td><td>￥${totalRmb.toFixed(1)}</td></tr>
      </tbody>
    </table>`;

  const box = document.getElementById(targetId);
  if (box) box.innerHTML = html;
}

// ===== 正向定价 =====
function calcForward() {
  const country = document.getElementById('country').value;
  const costCNY = parseFloat(document.getElementById('cost_forward').value) || 0;
  const weight = parseFloat(document.getElementById('weight_forward').value) || 0;
  const mode = document.getElementById('price_mode_forward').value;
  const marginPctInput = parseFloat(document.getElementById('margin_forward').value) || 0;
  const profitFixedCNY = parseFloat(document.getElementById('profit_forward').value) || 0;
  const adCostCNY = parseFloat(document.getElementById('adcost_forward').value) || 0;
  const commissionPct = parseFloat(document.getElementById('commission_forward').value) || 0;
  const returnPct = parseFloat(document.getElementById('return_forward').value) || 0;

  const rmbPerLocal = rates[country] || 9.0;
  const shipLocal = calcShippingLocal(country, weight);
  const shipCNY = shipLocal * rmbPerLocal;
  const effectiveCostCNY = costCNY + shipCNY + adCostCNY;
  const takeRate = 1 - (commissionPct / 100) - (returnPct / 100);
  const marginPct = marginPctInput / 100;

  let revenueAfterFeesCNY;
  if (mode === 'margin') revenueAfterFeesCNY = effectiveCostCNY / (1 - marginPct);
  else revenueAfterFeesCNY = effectiveCostCNY + profitFixedCNY;

  const finalLocal = revenueAfterFeesCNY / (takeRate * rmbPerLocal);
  document.getElementById('priceLocal_forward').textContent = getSymbol(country) + finalLocal.toFixed(1);
  document.getElementById('priceRMB_forward').textContent = "≈ " + (finalLocal * rmbPerLocal).toFixed(1) + " RMB";

  updateShippingDetail("shipping_forward", country, weight, rmbPerLocal);
}

// ===== 反推利润 =====
function calcReverse() {
  const country = document.getElementById('country').value;
  const sellLocal = parseFloat(document.getElementById('sell_reverse').value) || 0;
  const weightR = parseFloat(document.getElementById('weight_reverse').value) || 0;
  const costCNY_R = parseFloat(document.getElementById('cost_reverse').value) || 0;
  const adCostCNY_R = parseFloat(document.getElementById('adcost_reverse').value) || 0;
  const commissionPctR = parseFloat(document.getElementById('commission_reverse').value) || 0;
  const returnPctR = parseFloat(document.getElementById('return_reverse').value) || 0;

  const rmbPerLocal = rates[country] || 9.0;
  const shipLocalR = calcShippingLocal(country, weightR);
  const shipCNY_R = shipLocalR * rmbPerLocal;
  const effectiveCostCNY_R = costCNY_R + shipCNY_R + adCostCNY_R;
  const revenueAfterFeesCNY_R = sellLocal * rmbPerLocal * (1 - (commissionPctR / 100) - (returnPctR / 100));
  const profitCNY = revenueAfterFeesCNY_R - effectiveCostCNY_R;
  const profitRate = revenueAfterFeesCNY_R > 0 ? (profitCNY / revenueAfterFeesCNY_R) * 100 : 0;

  document.getElementById('profitAmount_reverse').textContent = profitCNY.toFixed(1) + " RMB";
  document.getElementById('profitRate_reverse').textContent = profitRate.toFixed(1) + " %";
  updateShippingDetail("shipping_reverse", country, weightR, rmbPerLocal);
}

['country','cost_forward','weight_forward','price_mode_forward','margin_forward','profit_forward','adcost_forward','commission_forward','return_forward'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => {
    calcForward(); calcReverse();
  });
});
['sell_reverse','weight_reverse','cost_reverse','adcost_reverse','commission_reverse','return_reverse'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => {
    calcForward(); calcReverse();
  });
});

window.onload = async () => {
  await fetchRates();
  calcForward();
  calcReverse();
};
