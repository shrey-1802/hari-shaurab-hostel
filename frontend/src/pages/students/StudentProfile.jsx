import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useStudents } from '../../context/StudentContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { BirthdayProfileSection, WishOnWhatsAppButton } from '../../components/birthdays';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { formatDate, calculateAge, isBirthdayToday, isBirthdayTomorrow } from '../../utils/helpers';
import {
  formatAmbrishLabel,
  parseAmbrishBoolean,
  formatPujaLabel,
  parsePujaBoolean,
  parseFoodList,
  getStudyYearLabel,
  getSemesterGroupsForYear,
  calculateAverageForSemesters,
  parseSemesterCgpas,
  calculateYearAverageCgpa,
} from '../../utils/academicHelpers';
import { ArrowLeft, Edit3, Trash2, Cake, Phone, Building2, GraduationCap, BookOpen, Users, Calendar, UserCheck, ShieldCheck, Mail } from 'lucide-react';
import { usePageTitle } from '../../utils/usePageTitle';
import { getWhatsAppUrl } from '../../utils/helpers';

export const StudentProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { students, deleteStudent, canAccessStudent, getRoomOccupancy } = useStudents();
  const { user, isMainLeader } = useAuth();
  const { showToast } = useNotifications();
  const [student, setStudent] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  usePageTitle(student ? `${student.full_name} — Profile` : 'Student Profile');

  useEffect(() => {
    const found = students.find((s) => s.id === id);
    if (found) {
      setStudent(found);
    }
  }, [id, students]);

  if (!student) {
    return (
      <Card className="text-center py-16">
        <h3 className="text-lg font-bold text-[#4A4A4A]">Student Not Found</h3>
        <p className="text-xs text-gray-500 mt-2 mb-4">The student record may have been removed.</p>
        <Link to="/students">
          <Button variant="primary" size="md">
            Return to Directory
          </Button>
        </Link>
      </Card>
    );
  }

  // Access control guard for Wing Leaders
  if (!isMainLeader && !canAccessStudent(student)) {
    return (
      <Card className="text-center py-16 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3">
          <Building2 className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-[#4A4A4A]">Access Restricted</h3>
        <p className="text-xs text-gray-500 mt-2 mb-4">
          This student is allocated to Floor {student.floor_number} (Room {student.room_number}), outside your assigned wing.
        </p>
        <Link to="/students">
          <Button variant="primary" size="md">
            Return to Directory
          </Button>
        </Link>
      </Card>
    );
  }

  const isToday = isBirthdayToday(student.dob);
  const isTomorrow = isBirthdayTomorrow(student.dob);

  // Roommates in the same room (capacity: 6 for 4000/6000, 2 for standard rooms)
  const roomOccupancy = getRoomOccupancy(student.floor_number, student.room_number);

  const handleDelete = async () => {
    await deleteStudent(student.id);
    showToast(`${student.full_name}'s record has been deleted`, 'info');
    navigate('/students');
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/students"
          className="inline-flex items-center gap-2 text-xs font-bold text-gray-500 hover:text-gold-600 transition-colors bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-soft-sm"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          Back to Directory
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/edit-student/${student.id}`}>
            <Button variant="secondary" size="sm" icon={Edit3}>
              Edit Details
            </Button>
          </Link>
          {isMainLeader && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleteModal(true)}
              className="text-red-500 border-red-200 hover:bg-red-50 font-bold"
              icon={Trash2}
            >
              Delete Student
            </Button>
          )}
        </div>
      </div>

      {/* Main Student Header Hero */}
      <Card className={`relative overflow-hidden ${isToday ? 'border-2 border-gold-400 shadow-gold-glow' : ''}`}>
        <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
          {/* 120px Circular Avatar with Gold Ring */}
          <div className="relative">
            <div className="w-[120px] h-[120px] rounded-full p-1.5 bg-gradient-to-tr from-gold-400 to-amber-300 shadow-soft-md">
              <img
                src={student.profile_image_url || student.profile_picture_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80'}
                alt={student.full_name}
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            {isToday && (
              <span className="absolute -bottom-2 -right-2 text-2xl" title="Birthday Today">
                🎂
              </span>
            )}
          </div>

          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#4A4A4A]">{student.full_name}</h2>
              <Badge variant="gold" size="md">Floor {student.floor_number}</Badge>
              <Badge variant="gray" size="md">Room {student.room_number}</Badge>
              {parseAmbrishBoolean(student.is_son_of_ambrish) === true && (
                <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300">
                  Son of Ambrish
                </span>
              )}
              {student.study_year && (
                <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-800 text-xs font-bold border border-blue-200">
                  {getStudyYearLabel(student.study_year)}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold border border-gray-200">
                Slot {roomOccupancy.students.findIndex((s) => s.id === student.id) + 1} of {roomOccupancy.capacity}
              </span>
              {isToday && <Badge variant="birthday" size="md">Birthday Today! 🎂</Badge>}
              {isTomorrow && (
                <span className="px-3 py-1 rounded-xl bg-gold-100 text-gold-800 border border-gold-300 text-xs font-bold">
                  Birthday Tomorrow 🎈
                </span>
              )}
            </div>

            <p className="text-sm font-medium text-gray-500 flex items-center justify-center md:justify-start gap-2">
              <GraduationCap className="w-4 h-4 text-gold-600" />
              <span>{student.department} • {student.college_name}</span>
            </p>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2 text-xs text-gray-600 font-semibold">
              <span className="flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-xl border">
                <Calendar className="w-3.5 h-3.5 text-gold-600" />
                DOB: {formatDate(student.dob)} ({calculateAge(student.dob)} yrs)
              </span>
              {/* Clickable phone number */}
              <a
                href={`tel:${student.student_mobile}`}
                className="flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-xl border hover:bg-gold-50 hover:border-gold-300 transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-gold-600" />
                {student.student_mobile}
              </a>
              {/* Creator details visible to Main Leader */}
              {isMainLeader && (
                <span className="flex items-center gap-1.5 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 text-amber-900 font-bold">
                  <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                  Filled by: {student.creator_name || 'Wing Leader'}
                </span>
              )}
            </div>
          </div>

          {/* Manual WhatsApp Direct Action (Strictly Manual, opens https://wa.me/{phone}) */}
          <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
            <WishOnWhatsAppButton
              studentPhone={student.whatsapp_number || student.student_mobile}
              studentName={student.full_name}
              variant={isToday ? 'primary' : 'whatsapp'}
              size="md"
              label="Wish on WhatsApp"
              className="w-full"
            />
          </div>
        </div>
      </Card>

      {/* Room Allocation & Roommate Card (Max 2 capacity) */}
      <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-soft-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gold-50 text-gold-600 flex items-center justify-center border border-gold-200">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#4A4A4A]">
              Room {student.room_number} (Floor {student.floor_number}) — Capacity: {roomOccupancy.capacity} Students
            </h4>
            <p className="text-xs text-gray-500">
              {roomOccupancy.students.filter((s) => s.id !== student.id).length > 0 ? (
                <span>
                  Co-resident Roommate(s):{' '}
                  {roomOccupancy.students
                    .filter((s) => s.id !== student.id)
                    .map((rm, idx, arr) => (
                      <React.Fragment key={rm.id}>
                        <Link to={`/student/${rm.id}`} className="font-bold text-gold-700 hover:underline">
                          {rm.full_name} ({rm.department})
                        </Link>
                        {idx < arr.length - 1 ? ', ' : ''}
                      </React.Fragment>
                    ))}
                </span>
              ) : (
                <span>
                  Single resident in room ({roomOccupancy.availableSlots} {roomOccupancy.availableSlots === 1 ? 'slot' : 'slots'} currently available).
                </span>
              )}
            </p>
          </div>
        </div>
        <Badge variant={roomOccupancy.isFull ? 'gold' : 'gray'} size="md">
          Occupancy: {roomOccupancy.count} / {roomOccupancy.capacity} {roomOccupancy.isFull ? '(FULL)' : `(${roomOccupancy.availableSlots} Available)`}
        </Badge>
      </div>

      {/* Dedicated Birthday Information Section (Requested Feature) */}
      <BirthdayProfileSection student={student} />

      {/* 2-Column Desktop Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 1: Personal & Contact Information */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
            <Users className="w-5 h-5 text-gold-600" />
            <h3 className="text-base font-bold text-[#4A4A4A]">Personal & Contact Details</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-gray-400 font-semibold block mb-0.5">Full Name</span>
              <span className="text-[#4A4A4A] font-bold text-sm">{student.full_name}</span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-0.5">Date of Birth</span>
              <span className="text-[#4A4A4A] font-bold text-sm">{formatDate(student.dob)}</span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-0.5">Student Mobile</span>
              <a href={`tel:${student.student_mobile}`} className="text-[#4A4A4A] font-bold text-sm hover:text-gold-600 transition-colors">
                {student.student_mobile}
              </a>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-0.5">WhatsApp Mobile</span>
              <a
                href={getWhatsAppUrl(student.whatsapp_number || student.student_mobile)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#4A4A4A] font-bold text-sm hover:text-green-600 transition-colors"
              >
                {student.whatsapp_number || student.student_mobile}
              </a>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-1">Son of Ambrish</span>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold border ${parseAmbrishBoolean(student.is_son_of_ambrish) === true
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : parseAmbrishBoolean(student.is_son_of_ambrish) === false
                    ? 'bg-gray-100 text-gray-700 border-gray-200'
                    : 'bg-gray-50 text-gray-500 border-gray-200'
                  }`}
              >
                {formatAmbrishLabel(student.is_son_of_ambrish)}
              </span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-1">Performs Puja</span>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold border ${parsePujaBoolean(student.does_puja) === true
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : parsePujaBoolean(student.does_puja) === false
                    ? 'bg-gray-100 text-gray-700 border-gray-200'
                    : 'bg-gray-50 text-gray-500 border-gray-200'
                  }`}
              >
                {formatPujaLabel(student.does_puja)}
              </span>
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-gray-400 font-semibold block mb-1">Food Liked</span>
                {parseFoodList(student.liked_food).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {parseFoodList(student.liked_food).map((item) => (
                      <span
                        key={item}
                        className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-gray-500 text-xs">Not listed</span>
                )}
              </div>
              <div>
                <span className="text-gray-400 font-semibold block mb-1">Food Disliked</span>
                {parseFoodList(student.disliked_food).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {parseFoodList(student.disliked_food).map((item) => (
                      <span
                        key={item}
                        className="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-semibold"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-gray-500 text-xs">Not listed</span>
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <span className="text-gray-400 font-semibold block mb-0.5">Hobbies & Interests</span>
              <span className="text-gray-700 font-medium bg-gold-50/60 p-2.5 rounded-xl border border-gold-200/60 block">
                {student.hobby || 'No hobbies listed'}
              </span>
            </div>
          </div>
        </Card>

        {/* Section 2: Parent / Guardian Information */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
            <Building2 className="w-5 h-5 text-gold-600" />
            <h3 className="text-base font-bold text-[#4A4A4A]">Parent / Emergency Contact</h3>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="col-span-2 sm:col-span-1">
              <span className="text-gray-400 font-semibold block mb-0.5">Parent / Guardian Name</span>
              <span className="text-[#4A4A4A] font-bold text-sm">{student.parent_name}</span>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-gray-400 font-semibold block mb-0.5">Parent Mobile Number</span>
              <span className="text-[#4A4A4A] font-bold text-sm">{student.parent_mobile}</span>
            </div>
            <div className="col-span-2 pt-2">
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-500">
                Authorized emergency contact on record for Hari-Saurabh Hostel administration.
              </div>
            </div>
          </div>
        </Card>

        {/* Section 3: Academic Information */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
            <BookOpen className="w-5 h-5 text-gold-600" />
            <h3 className="text-base font-bold text-[#4A4A4A]">Academic Record</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <span className="text-gray-400 font-semibold block mb-0.5">College / Institute</span>
              <span className="text-[#4A4A4A] font-bold text-sm">{student.college_name}</span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-0.5">Department / Branch</span>
              <span className="text-[#4A4A4A] font-bold text-sm">{student.department}</span>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-0.5">Year of Studying</span>
              <span className="text-[#4A4A4A] font-bold text-sm">
                {getStudyYearLabel(student.study_year) || 'Not Specified'}
              </span>
            </div>

            {student.study_year && getSemesterGroupsForYear(student.study_year).length > 0 ? (
              <div className="sm:col-span-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-gray-400 font-semibold">Semester CGPAs (All Years)</span>
                  {calculateYearAverageCgpa(student.study_year, student.semester_cgpas) && (
                    <span className="text-[11px] font-extrabold text-gold-700 bg-gold-50 border border-gold-200 px-2.5 py-0.5 rounded-full">
                      Overall Avg: {calculateYearAverageCgpa(student.study_year, student.semester_cgpas)} CGPA
                    </span>
                  )}
                </div>
                <div className="space-y-2.5">
                  {getSemesterGroupsForYear(student.study_year).map((group) => {
                    const cgpas = parseSemesterCgpas(student.semester_cgpas);
                    const groupAvg = calculateAverageForSemesters(group.semesters, cgpas);
                    return (
                      <div
                        key={group.year}
                        className={`p-3 rounded-xl border space-y-2 ${group.isCurrent
                          ? 'bg-gold-50/70 border-gold-300'
                          : 'bg-gray-50/80 border-gray-200'
                          }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-[#4A4A4A]">
                            {group.label} {group.isCurrent ? '(Current)' : '(Previous)'}
                          </span>
                          {groupAvg && (
                            <span className="text-[10px] font-bold text-gold-700">
                              Year Avg: {groupAvg}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          {group.semesters.map((sem) => {
                            const val = cgpas[sem.key];
                            return (
                              <div
                                key={sem.key}
                                className="p-2.5 rounded-lg bg-white border border-gray-200/80 flex flex-col gap-0.5"
                              >
                                <span className="text-[10px] font-semibold text-gray-500">
                                  {sem.label}
                                </span>
                                <span className="text-sm font-extrabold text-gold-700">
                                  {val !== undefined && val !== null && String(val).trim() !== ''
                                    ? `${val} CGPA`
                                    : 'Pending'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <span className="text-gray-400 font-semibold block mb-0.5">Semester Score / CGPA</span>
                <span className="text-gold-700 font-extrabold text-sm">{student.semester_result || 'N/A'}</span>
              </div>
            )}
          </div>
        </Card>

        {/* Section 4: Hostel & Non-Hostel Friends Network */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
            <Users className="w-5 h-5 text-gold-600" />
            <h3 className="text-base font-bold text-[#4A4A4A]">Friendship Graph</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 bg-gold-50/70 rounded-xl border border-gold-200">
              <span className="font-bold text-gold-800 block mb-1">🏢 Hostel Roommates & Friends:</span>
              <p className="text-gray-700 font-medium">{student.hostel_friends || 'None listed'}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
              <span className="font-bold text-gray-700 block mb-1">🎓 College / Non-Hostel Friends:</span>
              <p className="text-gray-600 font-medium">{student.non_hostel_friends || 'None listed'}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Confirm Student Removal"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600 leading-relaxed">
            Are you sure you want to remove <span className="font-bold text-[#4A4A4A]">{student.full_name}</span> from the hostel directory? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <Button variant="secondary" size="md" onClick={() => setShowDeleteModal(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="md" onClick={handleDelete} icon={Trash2}>
              Delete Record
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

