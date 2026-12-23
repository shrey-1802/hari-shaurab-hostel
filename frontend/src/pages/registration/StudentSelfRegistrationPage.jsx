import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { registrationService } from '../../services/registrationService';
import {
  SonOfAmbrishField,
  YearAndCgpaFields,
  DoesPujaField,
  FoodPreferenceField,
} from '../../components/students/StudentExtraFormFields';
import {
  cleanSemesterCgpasForYear,
  validateSemesterCgpas,
  formatSemesterResultSummary,
  formatAmbrishLabel,
  formatPujaLabel,
  composeFullName,
  getStudyYearLabel,
} from '../../utils/academicHelpers';
import { formatRoomRangeLabel } from '../../utils/roomConfig';
import {
  Building2,
  User,
  Phone,
  BookOpen,
  Heart,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Lock,
  ArrowRight,
} from 'lucide-react';

export const StudentSelfRegistrationPage = () => {
  const { token } = useParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [linkInfo, setLinkInfo] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ambrishError, setAmbrishError] = useState('');
  const [pujaError, setPujaError] = useState('');

  // Form Fields
  const [formData, setFormData] = useState({
    full_name: '',
    first_name: '',
    middle_name: '',
    last_name: '',
    date_of_birth: '',
    student_number: '',
    student_mobile: '',
    is_son_of_ambrish: null,
    does_puja: null,
    liked_food: '',
    disliked_food: '',
    parent_name: '',
    parent_mobile: '',
    college_name: '',
    department: '',
    study_year: '',
    semester_cgpas: {},
    semester_result: '',
    hobby: '',
    hostel_friends: '',
    non_hostel_friends: '',
    floor_number: '',
    room_number: '',
    profile_picture_url: '',
  });

  const [previewImage, setPreviewImage] = useState(null);

  useEffect(() => {
    fetchLinkDetails();
  }, [token]);

  const fetchLinkDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const info = await registrationService.getLinkInfo(token);
      setLinkInfo(info);
      if (info.is_all_access) {
        const defaultFloor = (info.allowed_floors && info.allowed_floors[0]) || 4;
        const floorRooms = (info.available_rooms || []).filter(
          (r) => Number(r.floor_number) === Number(defaultFloor)
        );
        const avail = floorRooms.find((r) => r.is_available);
        setFormData((prev) => ({
          ...prev,
          floor_number: defaultFloor,
          room_number: avail ? avail.room_number : '',
        }));
      } else {
        const avail = (info.available_rooms || []).find((r) => r.is_available);
        setFormData((prev) => ({
          ...prev,
          floor_number: Number(info.assigned_floor),
          room_number: avail ? avail.room_number : '',
        }));
      }
    } catch (err) {
      setError(err.message || 'Invalid or expired registration link.');
    } finally {
      setLoading(false);
    }
  };

  const handleFloorChange = (newFloor) => {
    const floorNum = Number(newFloor);
    const floorRooms = (linkInfo?.available_rooms || []).filter(
      (r) => Number(r.floor_number) === floorNum
    );
    const avail = floorRooms.find((r) => r.is_available);
    setFormData((prev) => ({
      ...prev,
      floor_number: floorNum,
      room_number: avail ? avail.room_number : '',
    }));
  };

  const activeFloor = linkInfo?.is_all_access
    ? Number(formData.floor_number || 4)
    : Number(linkInfo?.assigned_floor || 4);

  const visibleRooms = (linkInfo?.available_rooms || []).filter((r) =>
    linkInfo?.is_all_access ? Number(r.floor_number) === activeFloor : true
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAmbrishChange = (val) => {
    setAmbrishError('');
    setFormData((prev) => ({ ...prev, is_son_of_ambrish: val }));
  };

  const handleStudyYearChange = (yearVal) => {
    setFormData((prev) => ({ ...prev, study_year: yearVal }));
  };

  const handleCgpaChange = (semKey, value) => {
    setFormData((prev) => ({
      ...prev,
      semester_cgpas: {
        ...prev.semester_cgpas,
        [semKey]: value,
      },
    }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result);
        setFormData((prev) => ({ ...prev, profile_picture_url: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.room_number) {
      alert('Please select an available room number.');
      return;
    }

    if (!formData.date_of_birth) {
      alert('Date of Birth is compulsory.');
      return;
    }
    const dobDate = new Date(formData.date_of_birth);
    const currentYear = new Date().getFullYear();
    if (dobDate >= new Date() || dobDate.getFullYear() > currentYear) {
      alert('Date of Birth cannot be in the future or exceed current year.');
      return;
    }

    if (!formData.student_mobile || !formData.student_mobile.trim()) {
      alert('WhatsApp Number is compulsory.');
      return;
    }

    if (!formData.department || !formData.department.trim()) {
      alert('Please enter your Field of Study / Department.');
      return;
    }

    const composedName = composeFullName(
      formData.first_name,
      formData.middle_name,
      formData.last_name
    );
    if (!formData.first_name.trim() || !formData.last_name.trim()) {
      alert('Please enter your First Name and Last Name.');
      return;
    }

    if (typeof formData.is_son_of_ambrish !== 'boolean') {
      setAmbrishError('Please select whether you are a Son of Ambrish.');
      alert('Please select Yes or No for "Son of Ambrish?".');
      return;
    }

    if (typeof formData.does_puja !== 'boolean') {
      setPujaError('Please select whether you perform Puja.');
      alert('Please select Yes or No for "Do you perform Puja?".');
      return;
    }

    if (!formData.study_year) {
      alert('Please select your current Year of Studying.');
      return;
    }

    const cgpaErr = validateSemesterCgpas(formData.study_year, formData.semester_cgpas);
    if (cgpaErr) {
      alert(cgpaErr);
      return;
    }

    setSubmitting(true);
    try {
      const cleanedCgpas = cleanSemesterCgpasForYear(formData.study_year, formData.semester_cgpas);
      const summaryResult = formatSemesterResultSummary(
        formData.study_year,
        cleanedCgpas,
        formData.semester_result
      );

      await registrationService.submitSelfRegistration(token, {
        ...formData,
        full_name: composedName,
        first_name: formData.first_name.trim(),
        middle_name: formData.middle_name.trim(),
        last_name: formData.last_name.trim(),
        floor_number: activeFloor,
        study_year: Number(formData.study_year),
        semester_cgpas: cleanedCgpas,
        semester_result: summaryResult,
      });
      setFormData((prev) => ({ ...prev, full_name: composedName }));
      setSubmitted(true);
    } catch (err) {
      alert(err.message || 'Failed to submit registration form.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-amber-300 font-semibold text-sm">Validating Registration Link...</p>
        </div>
      </div>
    );
  }

  if (error || !linkInfo) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900/90 border border-red-500/30 rounded-3xl p-6 sm:p-8 text-center space-y-6 shadow-2xl backdrop-blur-xl">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 text-red-400 flex items-center justify-center mx-auto border border-red-500/20">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">Invalid Registration Link</h2>
            <p className="text-sm text-slate-400 mt-2">
              {error || 'This registration link does not exist, has expired, or was deactivated.'}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/50 text-xs text-slate-300 text-left">
            <strong className="text-amber-400">Next Steps:</strong> Please contact your designated Wing Leader to receive a valid, active registration link.
          </div>
          <p className="text-xs text-slate-500">
            No login is required — once you receive the correct link, open it directly to fill out your registration form.
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    const submittedSummary = formatSemesterResultSummary(
      formData.study_year,
      cleanSemesterCgpasForYear(formData.study_year, formData.semester_cgpas),
      ''
    );

    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 text-center space-y-6 shadow-2xl backdrop-blur-xl">
          <div className="w-20 h-20 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto ring-8 ring-emerald-500/10 animate-bounce">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div>
            <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold uppercase tracking-wider border border-amber-500/30">
              Registration Submitted
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-3">Welcome to Hari-Saurabh!</h2>
            <p className="text-sm text-slate-300 mt-2">
              Your self-registration request for <strong className="text-amber-400">Room {formData.room_number}</strong> (Floor {activeFloor}) has been received.
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-800/60 border border-slate-700/80 text-left space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-700/60 pb-2">
              <span className="text-slate-400">Student Name</span>
              <span className="font-bold text-white text-right">{formData.full_name}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-700/60 pb-2">
              <span className="text-slate-400">Son of Ambrish</span>
              <span className="font-bold text-amber-300">{formatAmbrishLabel(formData.is_son_of_ambrish)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-700/60 pb-2">
              <span className="text-slate-400">Performs Puja</span>
              <span className="font-bold text-amber-300">{formatPujaLabel(formData.does_puja)}</span>
            </div>
            {formData.study_year && (
              <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-700/60 pb-2">
                <span className="text-slate-400">Year & CGPA</span>
                <span className="font-bold text-white text-right">
                  {submittedSummary || getStudyYearLabel(formData.study_year)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-700/60 pb-2">
              <span className="text-slate-400">Assigned Floor</span>
              <span className="font-bold text-amber-400">Floor {activeFloor}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-700/60 pb-2">
              <span className="text-slate-400">Assigned Room</span>
              <span className="font-bold text-amber-400">Room {formData.room_number}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400">Registration Status</span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                REGISTERED
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Your details have been saved directly to the hostel directory under <strong className="text-slate-200">{linkInfo.wing_leader_name}</strong>.
          </p>

          <div className="py-3 px-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            Your registration is complete — you may safely close this page now.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-5 sm:py-10 px-3 sm:px-6 lg:px-8 w-full overflow-x-hidden">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-8 w-full min-w-0">

        {/* Top Header Card */}
        <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 rounded-2xl sm:rounded-3xl p-5 sm:p-8 lg:p-10 text-slate-950 shadow-2xl relative overflow-hidden">
          <div className="absolute -right-10 -bottom-10 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 relative z-10">
            <div className="space-y-2 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/15 text-slate-950 text-[11px] sm:text-xs font-black uppercase tracking-wider backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                Student Self Registration
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight">
                Hari-Saurabh Hostel Admission
              </h1>
              <p className="text-slate-900/90 text-xs sm:text-sm max-w-xl font-medium">
                {linkInfo.is_all_access
                  ? 'Fill your personal, academic, and social profile. Select Floor 4 or Floor 6 and choose any available room.'
                  : `Fill your personal, academic, and social profile. Your room assignment is locked to Floor ${linkInfo.assigned_floor} (Rooms ${formatRoomRangeLabel(linkInfo.assigned_floor, linkInfo.room_start, linkInfo.room_end)}).`}
              </p>
            </div>

            <div className="bg-slate-950/20 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 text-slate-950 text-left border border-slate-950/10 w-full md:w-auto md:min-w-[210px] shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-900/70 tracking-wider">Assigned Leader</div>
              <div className="font-extrabold text-sm text-slate-950">{linkInfo.wing_leader_name}</div>
              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 text-amber-400 text-xs font-extrabold">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                {linkInfo.is_all_access
                  ? 'All Floors Open (4 & 6)'
                  : `Floor ${linkInfo.assigned_floor} • ${formatRoomRangeLabel(linkInfo.assigned_floor, linkInfo.room_start, linkInfo.room_end)}`}
              </div>
            </div>
          </div>
        </div>

        {/* Form Container */}
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900/90 border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 lg:p-8 shadow-2xl backdrop-blur-xl space-y-6 sm:space-y-8 w-full min-w-0"
        >

          {/* Section 1: Locked Floor & Room Selection */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs sm:text-sm uppercase tracking-wider border-b border-slate-800 pb-2">
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Step 1: Floor & Room Selection</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              {/* Floor Selector (Open for Main Leader link, Locked for Wing Leader link) */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 flex flex-wrap items-center justify-between gap-1">
                  <span>{linkInfo.is_all_access ? 'Select Floor Number *' : 'Assigned Floor Number'}</span>
                  {linkInfo.is_all_access ? (
                    <span className="text-emerald-400 text-[11px] font-semibold">All Floors Allowed</span>
                  ) : (
                    <span className="text-amber-400 text-[11px] font-semibold flex items-center gap-1">
                      <Lock className="w-3 h-3 shrink-0" /> Auto-Assigned &amp; Locked
                    </span>
                  )}
                </label>
                {linkInfo.is_all_access ? (
                  <select
                    name="floor_number"
                    value={activeFloor}
                    onChange={(e) => handleFloorChange(e.target.value)}
                    required
                    className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20 transition-colors"
                  >
                    {(linkInfo.allowed_floors || [4, 6]).map((f) => (
                      <option key={f} value={f}>
                        Floor {f} Wing
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full min-h-[48px] sm:min-h-[52px] py-2.5 px-3.5 sm:px-4 rounded-xl bg-slate-800/80 border border-amber-500/40 text-amber-300 font-extrabold flex flex-wrap items-center justify-between gap-1 text-sm shadow-inner">
                    <span>Floor {linkInfo.assigned_floor}</span>
                    <span className="text-[11px] sm:text-xs font-normal text-slate-400">(Cannot be modified)</span>
                  </div>
                )}
              </div>

              {/* Room Selection Dropdown */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 flex flex-wrap items-center justify-between gap-1">
                  <span>Select Room Number *</span>
                  <span className="text-slate-400 text-[11px]">Cap: 2 (4000/6000: Cap 6)</span>
                </label>
                <select
                  name="room_number"
                  value={formData.room_number}
                  onChange={handleChange}
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20 transition-colors"
                >
                  <option value="" disabled>-- Select Assigned Room --</option>
                  {visibleRooms.map((room) => (
                    <option
                      key={`${room.floor_number}-${room.room_number}`}
                      value={room.room_number}
                      disabled={!room.is_available}
                    >
                      Room {room.room_number} {room.is_available ? `(${room.available_beds}/${room.capacity || 2} ${room.available_beds === 1 ? 'Bed' : 'Beds'} Available)` : `(FULL - ${room.capacity || 2}/${room.capacity || 2})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Room Availability Pill List */}
            <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-2">
              <div className="text-xs font-bold text-slate-400">
                {linkInfo.is_all_access
                  ? `Floor ${activeFloor} Rooms & Live Availability:`
                  : 'Wing Leader Allowed Rooms & Live Availability:'}
              </div>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                {visibleRooms.map((r) => (
                  <div
                    key={`${r.floor_number}-${r.room_number}`}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-between sm:justify-start gap-1.5 border ${r.is_available
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-red-500/10 text-red-400 border-red-500/30 opacity-60'
                      }`}
                  >
                    <span>Room {r.room_number}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-950/60 shrink-0">
                      {r.occupied}/{r.capacity || 2}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Section 2: Personal Details & Photo */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs sm:text-sm uppercase tracking-wider border-b border-slate-800 pb-2">
              <User className="w-4 h-4 shrink-0" />
              <span>Step 2: Personal Identification</span>
            </div>

            {/* Profile Photo Upload */}
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 p-3.5 sm:p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-800 border-2 border-dashed border-amber-500/40 flex items-center justify-center overflow-hidden shrink-0">
                {previewImage ? (
                  <img src={previewImage} alt="Profile Preview" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-9 h-9 text-slate-500" />
                )}
              </div>
              <div className="space-y-2 text-center sm:text-left flex-1 w-full min-w-0">
                <label className="text-xs font-bold text-slate-300 block">Upload Student Profile Picture</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="w-full max-w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-amber-500 file:text-slate-950 hover:file:bg-amber-400 transition-all cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">JPG, PNG or WEBP (Max 5MB)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">First Name *</label>
                <input
                  type="text"
                  name="first_name"
                  value={formData.first_name}
                  onChange={handleChange}
                  placeholder="Enter first name"
                  autoComplete="given-name"
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Middle Name</label>
                <input
                  type="text"
                  name="middle_name"
                  value={formData.middle_name}
                  onChange={handleChange}
                  placeholder="Enter middle name"
                  autoComplete="additional-name"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Last Name *</label>
                <input
                  type="text"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleChange}
                  placeholder="Enter last name"
                  autoComplete="family-name"
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Date of Birth * (DD/MM/YYYY)</label>
                <input
                  type="date"
                  name="date_of_birth"
                  max={new Date().toISOString().split('T')[0]}
                  value={formData.date_of_birth}
                  onChange={handleChange}
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Student Enrollment / Roll Number *</label>
                <input
                  type="text"
                  name="student_number"
                  value={formData.student_number}
                  onChange={handleChange}
                  placeholder="Enter enrollment / roll number"
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">WhatsApp Number * (Compulsory)</label>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  name="student_mobile"
                  value={formData.student_mobile}
                  onChange={handleChange}
                  placeholder="Enter WhatsApp number"
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              {/* Son of Ambrish? */}
              <div className="pt-1">
                <SonOfAmbrishField
                  value={formData.is_son_of_ambrish}
                  onChange={handleAmbrishChange}
                  required
                  theme="dark"
                  error={ambrishError}
                />
              </div>

              {/* Do you perform Puja? */}
              <div className="pt-1">
                <DoesPujaField
                  value={formData.does_puja}
                  onChange={(val) => {
                    setPujaError('');
                    setFormData((prev) => ({ ...prev, does_puja: val }));
                  }}
                  required
                  theme="dark"
                  error={pujaError}
                />
              </div>
            </div>
          </section>

          {/* Section 3: Parent Information */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs sm:text-sm uppercase tracking-wider border-b border-slate-800 pb-2">
              <Phone className="w-4 h-4 shrink-0" />
              <span>Step 3: Parent / Guardian Details</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Parent / Guardian Name</label>
                <input
                  type="text"
                  name="parent_name"
                  value={formData.parent_name}
                  onChange={handleChange}
                  placeholder="e.g. Mahendra Patel"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Parent Mobile Number</label>
                <input
                  type="tel"
                  inputMode="tel"
                  name="parent_mobile"
                  value={formData.parent_mobile}
                  onChange={handleChange}
                  placeholder="e.g. +91 9812345678"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>
            </div>
          </section>

          {/* Section 4: Academic Information */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs sm:text-sm uppercase tracking-wider border-b border-slate-800 pb-2">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Step 4: Academic Information</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">College / Institute Name</label>
                <input
                  type="text"
                  name="college_name"
                  value={formData.college_name}
                  onChange={handleChange}
                  placeholder="Enter college / institute name"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Field of Study / Department *</label>
                <input
                  type="text"
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  placeholder="Type your field, e.g. B.Tech Computer, B.Pharm, BBA..."
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              {/* Dynamic Year of Studying + Semester CGPA */}
              <div className="md:col-span-2">
                <YearAndCgpaFields
                  studyYear={formData.study_year}
                  semesterCgpas={formData.semester_cgpas}
                  onYearChange={handleStudyYearChange}
                  onCgpaChange={handleCgpaChange}
                  requiredYear={true}
                  theme="dark"
                />
              </div>
            </div>
          </section>

          {/* Section 5: Social Info, Food & Hobbies */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs sm:text-sm uppercase tracking-wider border-b border-slate-800 pb-2">
              <Heart className="w-4 h-4 shrink-0" />
              <span>Step 5: Food Preferences, Hobbies &amp; Friends</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FoodPreferenceField
                label="Food You Like"
                value={formData.liked_food}
                onChange={(val) => setFormData((prev) => ({ ...prev, liked_food: val }))}
                placeholder="Type food you like and tap Add"
                variant="like"
                theme="dark"
              />
              <FoodPreferenceField
                label="Food You Don't Like"
                value={formData.disliked_food}
                onChange={(val) => setFormData((prev) => ({ ...prev, disliked_food: val }))}
                placeholder="Type food you dislike and tap Add"
                variant="dislike"
                theme="dark"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Hobbies & Interests</label>
                <input
                  type="text"
                  name="hobby"
                  value={formData.hobby}
                  onChange={handleChange}
                  placeholder="e.g. Cricket, Coding, Music"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Hostel Friends</label>
                <input
                  type="text"
                  name="hostel_friends"
                  value={formData.hostel_friends}
                  onChange={handleChange}
                  placeholder="e.g. Amit, Snehal"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Non-Hostel Friends</label>
                <input
                  type="text"
                  name="non_hostel_friends"
                  value={formData.non_hostel_friends}
                  onChange={handleChange}
                  placeholder="e.g. Rohit"
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 rounded-xl bg-slate-950 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20"
                />
              </div>
            </div>
          </section>

          {/* Submit Button */}
          <div className="pt-4 border-t border-slate-800">
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] py-3.5 sm:py-4 px-6 sm:px-8 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 text-slate-950 font-black text-sm sm:text-base shadow-2xl hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin shrink-0" />
                  Submitting Registration...
                </>
              ) : (
                <>
                  <span>Complete Registration</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </>
              )}
            </button>
            <p className="text-center text-xs text-slate-500 mt-3 leading-relaxed">
              Your registration is saved immediately under <strong className="text-slate-300">{linkInfo.wing_leader_name}</strong>. No approval required.
            </p>
          </div>

        </form>
      </div>
    </div>
  );
};
