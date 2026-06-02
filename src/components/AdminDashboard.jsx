import React, { useState, useEffect, useRef } from 'react';
import { signOut } from 'firebase/auth';
import { collection, query, onSnapshot, doc, addDoc, updateDoc, deleteDoc, getDocs, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { 
  LogOut, Clock, Calendar, Plus, Edit2, Trash2, Archive, 
  ArrowUpRight, ArrowDownLeft, Wallet, Download, Search, 
  ChevronDown, X, RefreshCw, FileSpreadsheet, Eye, EyeOff
} from 'lucide-react';
import * as XLSX from 'xlsx';

const FALLBACK_CATEGORIES = [
  { id: 'salary', name: 'Salary', type: 'income' },
  { id: 'freelance', name: 'Freelance', type: 'income' },
  { id: 'investments', name: 'Investments', type: 'income' },
  { id: 'business', name: 'Business', type: 'income' },
  { id: 'rent', name: 'Rent', type: 'expense' },
  { id: 'utilities', name: 'Utilities', type: 'expense' },
  { id: 'groceries', name: 'Groceries', type: 'expense' },
  { id: 'dining-out', name: 'Dining Out', type: 'expense' },
  { id: 'entertainment', name: 'Entertainment', type: 'expense' },
  { id: 'transportation', name: 'Transportation', type: 'expense' },
  { id: 'insurance', name: 'Insurance', type: 'expense' },
  { id: 'shopping', name: 'Shopping', type: 'expense' }
];

export default function AdminDashboard({ user, onLogout }) {
  // State for Transactions & Categories
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [transactionType, setTransactionType] = useState('expense'); // 'income' or 'expense'
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [showAddCategory, setShowAddCategory] = useState(false);

  // Edit Modal State
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [editType, setEditType] = useState('expense');
  const [editCategory, setEditCategory] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // Clock State (IST Clock)
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');

  // Table Controls
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all', 'income', 'expense'
  const [showArchived, setShowArchived] = useState(false);

  // References for styled Excel export table
  const tableRef = useRef(null);

  // IST Real-Time Clock Effect
  useEffect(() => {
    const updateClock = () => {
      const optionsTime = {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      };
      const optionsDate = {
        timeZone: 'Asia/Kolkata',
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      };

      const now = new Date();
      setTimeStr(now.toLocaleTimeString('en-IN', optionsTime));
      setDateStr(now.toLocaleDateString('en-IN', optionsDate));
    };

    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch transactions and categories real-time
  useEffect(() => {
    setLoading(true);
    
    // Listen to Transactions
    const qTransactions = query(collection(db, 'transactions'));
    const unsubscribeTx = onSnapshot(qTransactions, (snapshot) => {
      const txList = [];
      snapshot.forEach((doc) => {
        txList.push({ id: doc.id, ...doc.data() });
      });
      // Sort recent on top
      txList.sort((a, b) => {
        // First sort by transaction date descending
        const dateDiff = new Date(b.date) - new Date(a.date);
        if (dateDiff !== 0) return dateDiff;
        // Then sort by creation time descending if dates are equal
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });
      setTransactions(txList);
      setLoading(false);
    }, (err) => {
      console.error("Transactions read error:", err);
      setLoading(false);
    });

    // Listen to Categories (with permissions error fallback)
    const qCategories = query(collection(db, 'categories'));
    const unsubscribeCat = onSnapshot(qCategories, (snapshot) => {
      const catList = [];
      snapshot.forEach((doc) => {
        catList.push({ id: doc.id, ...doc.data() });
      });
      setCategories(catList.length > 0 ? catList : FALLBACK_CATEGORIES);
    }, (err) => {
      console.warn("Categories read permission denied or error. Falling back to default list. Check Firestore security rules for 'categories' collection.", err);
      setCategories(FALLBACK_CATEGORIES);
    });

    return () => {
      unsubscribeTx();
      unsubscribeCat();
    };
  }, []);

  // Logout Handler
  const handleLogout = async () => {
    try {
      await signOut(auth);
      onLogout();
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  // Add Custom Category to Firestore
  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!customCategory.trim()) return;

    try {
      const catName = customCategory.trim();
      const catId = catName.toLowerCase().replace(/\s+/g, '-');
      
      await setDoc(doc(db, 'categories', catId), {
        name: catName,
        type: transactionType,
        createdAt: new Date().toISOString()
      });

      setCategory(catName);
      setCustomCategory('');
      setShowAddCategory(false);
    } catch (err) {
      console.error("Add category error:", err);
      alert(
        "Failed to save custom category because your database security rules restrict permissions for the 'categories' collection.\n\n" +
        "To enable custom categories, please update your Firestore Rules in your Firebase Console to include:\n\n" +
        "match /categories/{docId} {\n" +
        "  allow read, write: if request.auth != null;\n" +
        "}"
      );
    }
  };

  // Save Transaction
  const handleAddTransaction = async (e) => {
    e.preventDefault();
    if (!amount || !category || !date) {
      alert("Please fill in Amount, Category, and Date.");
      return;
    }

    try {
      await addDoc(collection(db, 'transactions'), {
        type: transactionType,
        category,
        amount: parseFloat(amount),
        date,
        description: description.trim(),
        archived: false,
        createdBy: user.uid,
        createdAt: new Date().toISOString()
      });

      // Reset Form fields
      setAmount('');
      setCategory('');
      setDescription('');
    } catch (err) {
      console.error("Add transaction error:", err);
      alert("Failed to save transaction.");
    }
  };

  // Archive / Unarchive Transaction
  const handleToggleArchive = async (tx) => {
    try {
      await updateDoc(doc(db, 'transactions', tx.id), {
        archived: !tx.archived
      });
    } catch (err) {
      console.error("Archive error:", err);
    }
  };

  // Delete Transaction
  const handleDeleteTransaction = async (id) => {
    if (!window.confirm("Are you sure you want to permanently delete this entry?")) return;
    try {
      await deleteDoc(doc(db, 'transactions', id));
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  // Open Edit Modal
  const openEditModal = (tx) => {
    setEditingTransaction(tx);
    setEditType(tx.type);
    setEditCategory(tx.category);
    setEditAmount(tx.amount.toString());
    setEditDate(tx.date);
    setEditDescription(tx.description || '');
  };

  // Save Edited Transaction
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editAmount || !editCategory || !editDate) {
      alert("Please fill in required fields.");
      return;
    }

    try {
      await updateDoc(doc(db, 'transactions', editingTransaction.id), {
        type: editType,
        category: editCategory,
        amount: parseFloat(editAmount),
        date: editDate,
        description: editDescription.trim(),
        updatedAt: new Date().toISOString()
      });

      setEditingTransaction(null);
    } catch (err) {
      console.error("Update transaction error:", err);
      alert("Failed to update transaction.");
    }
  };

  // Styled Excel Sheet Download - Multi-sheet, Month-wise
  const downloadExcel = () => {
    const timestamp = new Date().toISOString().split('T')[0];
    
    // Group transactions by Month-Year
    const transactionsByMonth = {};
    filteredTransactions.forEach(tx => {
      const dateObj = new Date(tx.date);
      const monthYear = dateObj.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      if (!transactionsByMonth[monthYear]) {
        transactionsByMonth[monthYear] = [];
      }
      transactionsByMonth[monthYear].push(tx);
    });

    const monthNames = Object.keys(transactionsByMonth);
    // Sort months chronologically (recent first)
    monthNames.sort((a, b) => new Date(b) - new Date(a));

    if (monthNames.length === 0) {
      alert("No transactions available to download.");
      return;
    }

    // Build the Multi-sheet Excel HTML content
    const htmlContent = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8"/>
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              ${monthNames.map((month) => `
                <x:ExcelWorksheet>
                  <x:Name>${month}</x:Name>
                  <x:WorksheetOptions>
                    <x:DisplayGridlines/>
                  </x:WorksheetOptions>
                </x:ExcelWorksheet>
              `).join('')}
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          table { border-collapse: collapse; font-family: Calibri, sans-serif; font-size: 11pt; margin-bottom: 30px; }
          th { background-color: #0F172A; color: #FFFFFF; font-weight: bold; border: 1px solid #94A3B8; padding: 10px; text-align: left; }
          td { border: 1px solid #CBD5E1; padding: 8px; vertical-align: middle; }
          
          /* Full Shell Highlight Row Colors according to Type */
          .row-income td { background-color: #DEF7EC; color: #03543F; border: 1px solid #A2E9C1; font-weight: bold; }
          .row-expense td { background-color: #FDE8E8; color: #9B1C1C; border: 1px solid #F8B4B4; font-weight: bold; }
          
          .s-no { text-align: center; }
          .date { text-align: center; }
          .category { }
          .amount { text-align: right; }
          .desc { }
          
          /* Summary formatting */
          .summary-label { font-weight: bold; background-color: #F1F5F9; color: #1E293B; text-align: left; border: 1px solid #94A3B8; }
          .summary-income { font-weight: bold; background-color: #DEF7EC; color: #03543F; text-align: right; border: 1px solid #94A3B8; }
          .summary-expense { font-weight: bold; background-color: #FDE8E8; color: #9B1C1C; text-align: right; border: 1px solid #94A3B8; }
          .summary-net-positive { font-weight: bold; background-color: #D1FAE5; color: #065F46; text-align: right; border: 1px solid #059669; }
          .summary-net-negative { font-weight: bold; background-color: #FEE2E2; color: #991B1B; text-align: right; border: 1px solid #DC2626; }
          .summary-net-neutral { font-weight: bold; background-color: #F1F5F9; color: #475569; text-align: right; border: 1px solid #94A3B8; }
        </style>
      </head>
      <body>
        ${monthNames.map((month) => {
          const monthTx = transactionsByMonth[month];
          
          // Calculate totals for this specific month
          const mIncome = monthTx
            .filter(tx => tx.type === 'income')
            .reduce((sum, tx) => sum + tx.amount, 0);
          
          const mExpense = monthTx
            .filter(tx => tx.type === 'expense')
            .reduce((sum, tx) => sum + tx.amount, 0);
            
          const mNet = mIncome - mExpense;

          return `
            <!-- Sheet: ${month} -->
            <h2 style="font-family: Calibri, sans-serif; color: #0F172A;">Financial Report - ${month}</h2>
            <p style="font-family: Calibri, sans-serif; font-size: 10pt; color: #64748B; margin-top: -10px;">Generated on: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (IST)</p>
            <table>
              <thead>
                <tr>
                  <th style="width: 55px;">S.No.</th>
                  <th style="width: 130px;">Date</th>
                  <th style="width: 90px;">Type</th>
                  <th style="width: 160px;">Category</th>
                  <th style="width: 140px;">Amount (INR)</th>
                  <th style="width: 250px;">Description</th>
                </tr>
              </thead>
              <tbody>
                ${monthTx.map((tx, idx) => {
                  const formattedDate = new Date(tx.date).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                  });
                  return `
                    <tr class="${tx.type === 'income' ? 'row-income' : 'row-expense'}">
                      <td class="s-no">${idx + 1}</td>
                      <td class="date">${formattedDate}</td>
                      <td style="text-align: center;">${tx.type.toUpperCase()}</td>
                      <td class="category">${tx.category}</td>
                      <td class="amount">₹${tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td class="desc">${tx.description || '-'}</td>
                    </tr>
                  `;
                }).join('')}
                
                <!-- Empty separator row -->
                <tr>
                  <td colspan="6" style="border: none; height: 18px;"></td>
                </tr>
                
                <!-- Month Summary rows -->
                <tr>
                  <td colspan="3" style="border: none;"></td>
                  <td class="summary-label">TOTAL INCOME</td>
                  <td class="summary-income">₹${mIncome.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td colspan="1" style="border: none;"></td>
                </tr>
                <tr>
                  <td colspan="3" style="border: none;"></td>
                  <td class="summary-label">TOTAL EXPENSES</td>
                  <td class="summary-expense">₹${mExpense.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td colspan="1" style="border: none;"></td>
                </tr>
                <tr>
                  <td colspan="3" style="border: none;"></td>
                  <td class="summary-label">NET BALANCE</td>
                  <td class="${mNet > 0 ? 'summary-net-positive' : mNet < 0 ? 'summary-net-negative' : 'summary-net-neutral'}">
                    ₹${mNet.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td colspan="1" style="border: none;"></td>
                </tr>
              </tbody>
            </table>
          `;
        }).join('')}
      </body>
      </html>
    `;

    const blob = new Blob([htmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VirtueTech_Report_${timestamp}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filter Categories by currently selected transaction type (income / expense)
  const filteredCategories = categories.filter(c => c.type === transactionType);
  const editFilteredCategories = categories.filter(c => c.type === editType);

  // Filter & Search Transactions
  const filteredTransactions = transactions.filter(tx => {
    // Filter by Search term
    const matchesSearch = 
      tx.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (tx.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      tx.amount.toString().includes(searchTerm);
    
    // Filter by Type
    const matchesType = typeFilter === 'all' || tx.type === typeFilter;

    // Filter by Archive status
    const matchesArchive = tx.archived === showArchived;

    return matchesSearch && matchesType && matchesArchive;
  });

  // Calculate totals
  const totalIncome = transactions
    .filter(tx => tx.type === 'income' && !tx.archived)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalExpense = transactions
    .filter(tx => tx.type === 'expense' && !tx.archived)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const netBalance = totalIncome - totalExpense;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col antialiased">
      
      {/* Premium Header */}
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-slate-200 py-3.5 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          
          {/* Logo & Identity */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
                <span className="bg-indigo-600 text-white p-1 rounded-md text-sm font-black shadow-md shadow-indigo-200">VT</span>
                VirtueTech Expenses
              </h1>
              <p className="text-slate-500 text-xs mt-0.5 font-medium">Logged in: <span className="text-indigo-600 font-semibold">{user.displayName || user.email}</span></p>
            </div>
            
            {/* Quick Logout for Mobile */}
            <button 
              onClick={handleLogout}
              className="md:hidden p-2 text-slate-500 hover:text-red-600 hover:bg-slate-100 rounded-lg transition-all"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>

          {/* Real-time IST Clock & Date */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-6 bg-slate-100/70 py-1.5 px-3 rounded-xl border border-slate-200/50 self-start md:self-auto w-full md:w-auto justify-between sm:justify-start">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>{dateStr || 'Loading Date...'}</span>
            </div>
            <div className="h-4 w-px bg-slate-300 hidden sm:block"></div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 bg-white py-1 px-2.5 rounded-lg border border-slate-200 shadow-sm shrink-0">
              <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0 animate-pulse" />
              <span>{timeStr || 'IST --:--:--'}</span>
              <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest ml-1 bg-indigo-50 px-1 py-0.5 rounded">IST</span>
            </div>
          </div>

          {/* Logout Button Desktop */}
          <button
            onClick={handleLogout}
            className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-600 rounded-lg text-xs font-semibold border border-slate-200 hover:border-red-200 transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>

        </div>
      </header>

      {/* Main Dashboard Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        
        {/* KPI Scorecard Widgets */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          
          {/* Income Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between hover:shadow-md transition-all duration-300">
            <div className="space-y-1">
              <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Active Income</span>
              <h3 className="text-2xl font-extrabold text-slate-950">₹{totalIncome.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</h3>
            </div>
            <div className="bg-emerald-50 text-emerald-600 p-3 rounded-xl border border-emerald-100">
              <ArrowUpRight className="w-6 h-6" />
            </div>
          </div>

          {/* Expenses Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between hover:shadow-md transition-all duration-300">
            <div className="space-y-1">
              <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Active Expenses</span>
              <h3 className="text-2xl font-extrabold text-slate-950">₹{totalExpense.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</h3>
            </div>
            <div className="bg-red-50 text-red-600 p-3 rounded-xl border border-red-100">
              <ArrowDownLeft className="w-6 h-6" />
            </div>
          </div>

        </section>

        {/* Dynamic Split Layout */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* LEFT: Dynamic Transaction Input Form */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden sticky top-[90px]">
            
            {/* Header with Sliding Switch */}
            <div className="p-5 border-b border-slate-100 space-y-4">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Record Transaction</h3>
                <p className="text-xs text-slate-500 font-medium">Add entries to your ledger</p>
              </div>

              {/* SLIDING TAB SELECTOR */}
              <div className="relative p-1 bg-slate-100 rounded-xl flex">
                <div 
                  className={`absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white rounded-lg shadow-sm border border-slate-200/50 transition-all duration-300 ease-out-back ${
                    transactionType === 'income' ? 'translate-x-0' : 'translate-x-[100%]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => { setTransactionType('income'); setCategory(''); }}
                  className={`flex-1 relative z-10 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    transactionType === 'income' ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Income
                </button>
                <button
                  type="button"
                  onClick={() => { setTransactionType('expense'); setCategory(''); }}
                  className={`flex-1 relative z-10 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    transactionType === 'expense' ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Expense
                </button>
              </div>
            </div>

            {/* Input Form Body */}
            <div className="p-5">
              <form onSubmit={handleAddTransaction} className="space-y-4">
                
                {/* Amount input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="amount">
                    Amount (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 focus:ring-offset-0 transition-all text-slate-800"
                  />
                </div>

                {/* Date input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="date">
                    Transaction Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 focus:ring-offset-0 transition-all text-slate-800"
                  />
                </div>

                {/* Dynamic Category Selector */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="category">
                      Category <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddCategory(!showAddCategory)}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5 bg-indigo-50 hover:bg-indigo-100/70 px-2 py-0.5 rounded transition-all cursor-pointer"
                    >
                      {showAddCategory ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      {showAddCategory ? 'Cancel' : 'New'}
                    </button>
                  </div>

                  {/* Add Custom Category Sub-form */}
                  {showAddCategory ? (
                    <div className="flex gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl animate-fadeIn">
                      <input
                        type="text"
                        placeholder="New category..."
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value)}
                        className="flex-1 px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-500 text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 active:scale-95 transition-all cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <select
                      id="category"
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-200 bg-white rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition-all text-slate-800 appearance-none cursor-pointer"
                      style={{ backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'></polyline></svg>")`, backgroundPosition: 'right 12px center', backgroundSize: '16px', backgroundRepeat: 'no-repeat' }}
                    >
                      <option value="">Select Category</option>
                      {filteredCategories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Description input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="description">
                    Notes / Description
                  </label>
                  <textarea
                    id="description"
                    placeholder="Provide details (optional)..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows="2"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 focus:ring-offset-0 transition-all text-slate-800 resize-none"
                  />
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  className={`w-full py-2.5 px-4 text-white rounded-xl text-sm font-semibold tracking-wide hover:shadow-lg hover:scale-[1.01] active:scale-95 transition-all duration-300 cursor-pointer flex items-center justify-center gap-2 ${
                    transactionType === 'income'
                      ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 shadow-emerald-100'
                      : 'bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-700 hover:to-rose-600 shadow-rose-100'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  Save {transactionType === 'income' ? 'Income' : 'Expense'} Entry
                </button>

              </form>
            </div>

          </div>

          {/* RIGHT: Transaction Log & Filters */}
          <div className="lg:col-span-8 space-y-4">
            
            {/* Table Filters Header */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              
              {/* Left Side: Tabs + Search */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-grow max-w-xl">
                
                {/* Search input */}
                <div className="relative flex-grow">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search category, desc, amount..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-1.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition-all text-slate-800"
                  />
                </div>

                {/* Type Filter Select */}
                <div className="relative shrink-0">
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full sm:w-auto px-3.5 pr-8 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:border-indigo-500 transition-all text-slate-700 appearance-none cursor-pointer font-semibold"
                    style={{ backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'></polyline></svg>")`, backgroundPosition: 'right 8px center', backgroundSize: '12px', backgroundRepeat: 'no-repeat' }}
                  >
                    <option value="all">All Types</option>
                    <option value="income">Incomes Only</option>
                    <option value="expense">Expenses Only</option>
                  </select>
                </div>

              </div>

              {/* Right Side: Archive Toggle */}
              <div className="flex items-center justify-between sm:justify-end gap-3.5 border-t border-slate-100 md:border-none pt-3 md:pt-0 shrink-0">
                
                {/* Archive switch */}
                <button
                  type="button"
                  onClick={() => setShowArchived(!showArchived)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    showArchived 
                      ? 'bg-amber-50 text-amber-700 border-amber-200' 
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  {showArchived ? 'Viewing Archived' : 'Show Archived'}
                </button>

              </div>

            </div>

            {/* Table Container */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              
              {/* Table Action Bar */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">Ledger Entries</h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Showing {filteredTransactions.length} of {transactions.length} entries
                  </p>
                </div>

                {/* DOWNLOAD EXCEL BUTTON - Colors specified */}
                {filteredTransactions.length > 0 && (
                  <button
                    onClick={downloadExcel}
                    className="flex items-center gap-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-100 active:scale-95 transition-all cursor-pointer"
                    title="Export styled Excel file"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Download Excel
                  </button>
                )}
              </div>

              {/* Main Ledger Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse" ref={tableRef}>
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold text-xs uppercase tracking-wider bg-slate-50/20">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Description</th>
                      <th className="px-5 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {loading ? (
                      <tr>
                        <td colSpan="6" className="px-5 py-12 text-center text-slate-400">
                          <div className="flex flex-col items-center justify-center gap-2.5">
                            <span className="w-6 h-6 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></span>
                            <span className="font-medium">Syncing with Firestore...</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="px-5 py-12 text-center text-slate-400">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <span className="text-slate-300">No matching transactions found</span>
                            <span className="text-[10px] text-slate-400">Try creating a new entry or clearing your search filters</span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map((tx) => (
                        <tr 
                          key={tx.id} 
                          className={`hover:bg-slate-50/50 transition-colors ${
                            tx.archived ? 'opacity-70 bg-slate-100/20' : ''
                          }`}
                        >
                          {/* Date */}
                          <td className="px-5 py-3.5 whitespace-nowrap text-slate-600 font-medium">
                            {new Date(tx.date).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </td>
                          
                          {/* Type */}
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full font-bold uppercase text-[9px] border ${
                              tx.type === 'income' 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                                : 'bg-rose-50 text-rose-700 border-rose-100'
                            }`}>
                              {tx.type}
                            </span>
                          </td>

                          {/* Category */}
                          <td className="px-5 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                            {tx.category}
                          </td>

                          {/* Amount - color coded as requested */}
                          <td className={`px-5 py-3.5 text-right font-extrabold text-sm whitespace-nowrap ${
                            tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                          }`}>
                            ₹{tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          {/* Description */}
                          <td className="px-5 py-3.5 text-slate-500 max-w-[200px] truncate" title={tx.description}>
                            {tx.description || <em className="text-slate-300">None</em>}
                          </td>

                          {/* Action controls */}
                          <td className="px-5 py-3.5 whitespace-nowrap text-center">
                            <div className="inline-flex items-center gap-1">
                              
                              {/* Edit Action */}
                              <button
                                onClick={() => openEditModal(tx)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-all cursor-pointer"
                                title="Edit entry"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {/* Archive / Unarchive Action */}
                              <button
                                onClick={() => handleToggleArchive(tx)}
                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                                  tx.archived
                                    ? 'text-amber-600 bg-amber-50 hover:bg-amber-100'
                                    : 'text-slate-400 hover:text-amber-600 hover:bg-slate-100'
                                }`}
                                title={tx.archived ? 'Restore entry' : 'Archive entry'}
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>

                              {/* Delete Action */}
                              <button
                                onClick={() => handleDeleteTransaction(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
                                title="Delete entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>

                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

            </div>

          </div>

        </section>

      </main>

      {/* Premium Edit Modal */}
      {editingTransaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-scaleUp">
            
            {/* Modal Header */}
            <div className="bg-slate-950 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">Edit Transaction</h3>
                <p className="text-xs text-slate-400 font-medium">Modify entry records in Firestore</p>
              </div>
              <button
                onClick={() => setEditingTransaction(null)}
                className="text-slate-400 hover:text-white p-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form body */}
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              
              {/* Type Switcher inside modal */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => { setEditType('income'); setEditCategory(''); }}
                  className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    editType === 'income' ? 'bg-white text-emerald-600 shadow-sm border border-slate-200/50' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Income
                </button>
                <button
                  type="button"
                  onClick={() => { setEditType('expense'); setEditCategory(''); }}
                  className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    editType === 'expense' ? 'bg-white text-rose-600 shadow-sm border border-slate-200/50' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Expense
                </button>
              </div>

              {/* Amount field */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="editAmount">
                  Amount (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  id="editAmount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition-all text-slate-800 font-medium"
                />
              </div>

              {/* Date field */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="editDate">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  id="editDate"
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition-all text-slate-800"
                />
              </div>

              {/* Category dropdown field */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="editCategory">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="editCategory"
                  required
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 bg-white rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition-all text-slate-800 cursor-pointer appearance-none"
                  style={{ backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'></polyline></svg>")`, backgroundPosition: 'right 12px center', backgroundSize: '16px', backgroundRepeat: 'no-repeat' }}
                >
                  <option value="">Select Category</option>
                  {editFilteredCategories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Description field */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider" htmlFor="editDescription">
                  Notes / Description
                </label>
                <textarea
                  id="editDescription"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows="2"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition-all text-slate-800 resize-none"
                />
              </div>

              {/* Actions controls */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTransaction(null)}
                  className="flex-1 py-2 px-4 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-semibold tracking-wide transition-all cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold tracking-wide shadow-md active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  Save Modifications
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* Styled offscreen/hidden table or containers are generated dynamically, keeping UI robust */}

    </div>
  );
}
